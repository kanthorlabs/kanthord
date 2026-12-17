import { realpath, stat } from "node:fs/promises";
import { userInfo } from "node:os";
import { join, resolve } from "node:path";
import {
	ContainerError,
	credentialDirectoryList,
	ErrorCode,
	isWithin,
	MountMode,
	MountTarget,
	mountTargetOf,
} from "@kanthord/contracts/src/v1/agent.ts";
import {
	ContainerPlatformParams,
	DirectoryKind,
} from "@kanthord/contracts/src/v1/container.ts";
import { z } from "zod";

const MountOption = {
	mount: "mount",
	directory: "directory",
	session: "session",
	repository: "repository",
	output: "output",
	credential: "credential",
} as const;

type MountOption = (typeof MountOption)[keyof typeof MountOption];

const CheckedMount = z.object({
	source: z.string(),
	target: z.string(),
	mode: z.enum(MountMode),
	option: z.enum(MountOption),
	given: z.string(),
});
export type CheckedMount = z.infer<typeof CheckedMount>;

const CheckedMountList = z.array(CheckedMount);

interface Place {
	path: string;
	identity: string;
}

interface Candidate extends CheckedMount {
	place: Place | undefined;
}

interface RuleParams {
	candidateList: Candidate[];
	position: number;
}

type Rule = (
	candidate: Candidate,
	params: RuleParams,
) => Promise<string | undefined>;

const rootPath = "/";
const separator = "/";

const directoryOptionList: MountOption[] = [
	MountOption.directory,
	MountOption.session,
	MountOption.repository,
	MountOption.output,
	MountOption.credential,
];

const isSome = async (matchList: Promise<boolean>[]): Promise<boolean> =>
	(await Promise.all(matchList)).includes(true);

const identityOf = async (path: string): Promise<string | undefined> => {
	try {
		const found = await stat(path, { bigint: true });
		return `${found.dev}:${found.ino}`;
	} catch {
		return undefined;
	}
};

const realPathOf = async (path: string): Promise<string | undefined> => {
	try {
		return await realpath(path);
	} catch {
		return undefined;
	}
};

const placeOf = async (path: string): Promise<Place | undefined> => {
	const realPath = await realPathOf(path);
	const identity =
		realPath === undefined ? undefined : await identityOf(realPath);
	if (realPath === undefined || identity === undefined) {
		return undefined;
	}
	return { path: realPath, identity };
};

const isDirectory = async (path: string): Promise<boolean> => {
	try {
		return (await stat(path)).isDirectory();
	} catch {
		return false;
	}
};

const partListOf = (path: string): string[] =>
	path.split(separator).filter((part) => part !== "");

const chainOf = (path: string): Promise<(string | undefined)[]> => {
	const partList = partListOf(path);
	return Promise.all([
		...partList.map((_, position) =>
			identityOf(
				`${separator}${partList.slice(0, position + 1).join(separator)}`,
			),
		),
		identityOf(rootPath),
	]);
};

const isInside = async (
	place: Place,
	protectedPlace: Place,
): Promise<boolean> =>
	(await chainOf(place.path)).includes(protectedPlace.identity);

const identityUnder = async (
	place: Place,
	path: string,
): Promise<string | undefined> => {
	const realPath = (await realPathOf(path)) ?? "";
	return isWithin(realPath, place.path) ? identityOf(realPath) : undefined;
};

const isAncestorOf = async (
	place: Place,
	protectedPlace: Place,
): Promise<boolean> => {
	const partList = partListOf(protectedPlace.path);
	return (
		place.identity === protectedPlace.identity ||
		isSome(
			partList.map(
				async (_, position) =>
					(await identityUnder(
						place,
						join(place.path, ...partList.slice(position)),
					)) === protectedPlace.identity,
			),
		)
	);
};

const placeListOf = async (pathList: string[]): Promise<Place[]> =>
	(await Promise.all(pathList.map(placeOf))).flatMap((place) => place ?? []);

const homePlaceListOf = (): Promise<Place[]> =>
	placeListOf(
		[(process.env.HOME ?? "").trim(), userInfo().homedir].filter(
			(path) => path !== "",
		),
	);

const credentialPlaceListOf = (homeList: Place[]): Promise<Place[]> =>
	placeListOf(
		homeList.flatMap((home) =>
			credentialDirectoryList.map((name) => join(home.path, name)),
		),
	);

const sourceDetailOf = (candidate: Candidate): Record<string, string> => ({
	option: candidate.option,
	source: candidate.given,
	realPath: candidate.place?.path ?? "",
});

const requireDirectory: Rule = async (candidate) =>
	directoryOptionList.includes(candidate.option) &&
	!(await isDirectory(candidate.place?.path ?? ""))
		? ErrorCode.mountSourceNotDirectory
		: undefined;

const requireNoRoot: Rule = async (candidate) =>
	candidate.place?.identity === (await identityOf(rootPath))
		? ErrorCode.mountRootSource
		: undefined;

const requireNoHome: Rule = async (candidate) => {
	const place = candidate.place;
	return place !== undefined &&
		(await isSome(
			(await homePlaceListOf()).map((home) => isAncestorOf(place, home)),
		))
		? ErrorCode.mountHomeSource
		: undefined;
};

const requireNoCredential: Rule = async (candidate) => {
	const place = candidate.place;
	if (place === undefined || !(await isDirectory(place.path))) {
		return undefined;
	}
	const credentialList = await credentialPlaceListOf(await homePlaceListOf());
	return (await isSome(
		credentialList.map(
			async (credential) =>
				(await isInside(place, credential)) || isAncestorOf(place, credential),
		),
	))
		? ErrorCode.mountCredentialSource
		: undefined;
};

const requireNoWritable: Rule = async (
	candidate: Candidate,
	params: RuleParams,
) => {
	const place = candidate.place;
	if (place === undefined || candidate.mode !== MountMode.readOnly) {
		return undefined;
	}
	return (await isSome(
		params.candidateList.map(
			async (other, position) =>
				position !== params.position &&
				other.mode === MountMode.readWrite &&
				other.place !== undefined &&
				isInside(place, other.place),
		),
	))
		? ErrorCode.mountWritableSource
		: undefined;
};

const sourceRuleList: Rule[] = [
	requireDirectory,
	requireNoRoot,
	requireNoHome,
	requireNoCredential,
	requireNoWritable,
];

const candidateOf = async (mount: CheckedMount): Promise<Candidate> => ({
	...mount,
	target:
		mount.option === MountOption.mount
			? mountTargetOf(mount.target)
			: mount.target,
	place: await placeOf(resolve(mount.source)),
});

const ownMountListOf = (params: ContainerPlatformParams): CheckedMount[] => [
	...(params.repository === undefined
		? []
		: [
				{
					option: MountOption.repository,
					given: params.repository.copy,
					source: params.repository.copy,
					target: MountTarget.repository,
					mode: MountMode.readOnly,
				},
			]),
	...(params.output === undefined
		? []
		: [
				{
					option: MountOption.output,
					given: params.output,
					source: params.output,
					target: MountTarget.output,
					mode: MountMode.readWrite,
				},
			]),
	...(params.credential === undefined
		? []
		: [
				{
					option: MountOption.credential,
					given: params.credential,
					source: params.credential,
					target: MountTarget.credential,
					mode: MountMode.readWrite,
				},
			]),
];

const mountListOf = (params: ContainerPlatformParams): CheckedMount[] => [
	...params.mounts.map((mount) => ({
		...mount,
		option: MountOption.mount,
		given: mount.source,
	})),
	...(params.directory.kind === DirectoryKind.mount
		? [
				{
					option: MountOption.directory,
					given: params.directory.path,
					source: params.directory.path,
					target: MountTarget.directory,
					mode: MountMode.readWrite,
				},
			]
		: []),
	{
		option: MountOption.session,
		given: params.session,
		source: params.session,
		target: MountTarget.session,
		mode: MountMode.readWrite,
	},
	...ownMountListOf(params),
];

const requireCandidate = async (
	candidate: Candidate,
	params: RuleParams,
): Promise<void> => {
	if (candidate.place === undefined) {
		throw new ContainerError(ErrorCode.mountSourceMissing, {
			detail: { option: candidate.option, source: candidate.given },
		});
	}
	for (const rule of sourceRuleList) {
		const code = await rule(candidate, params);
		if (code !== undefined) {
			throw new ContainerError(code, { detail: sourceDetailOf(candidate) });
		}
	}
};

export const checkedMountListOf = async (
	params: ContainerPlatformParams,
): Promise<CheckedMount[]> => {
	z.parse(ContainerPlatformParams, params);
	const candidateList = await Promise.all(mountListOf(params).map(candidateOf));
	for (const [position, candidate] of candidateList.entries()) {
		await requireCandidate(candidate, { candidateList, position });
	}
	return candidateList.map((candidate) => ({
		option: candidate.option,
		given: candidate.given,
		source: candidate.place?.path ?? candidate.source,
		target: candidate.target,
		mode: candidate.mode,
	}));
};

const quote = (text: string): string => `"${text.replaceAll('"', '""')}"`;

export const mountArgumentListOf = (mountList: CheckedMount[]): string[] =>
	z
		.parse(CheckedMountList, mountList)
		.flatMap((mount) => [
			"--mount",
			[
				"type=bind",
				quote(`source=${mount.source}`),
				quote(`target=${mount.target}`),
				`readonly=${mount.mode === MountMode.readOnly}`,
			].join(","),
		]);
