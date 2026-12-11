import { realpathSync, statSync } from "node:fs";
import { userInfo } from "node:os";
import { join, resolve } from "node:path";
import {
	ContainerError,
	type ContainerPlatformParams,
	credentialDirectoryList,
	ErrorCode,
	isWithin,
	type Mount,
	MountMode,
	MountTarget,
	mountTargetOf,
} from "@kanthord/contracts/src/v1/agent.ts";

const MountOption = {
	mount: "mount",
	directory: "directory",
	session: "session",
	repository: "repository",
	output: "output",
} as const;

type MountOption = (typeof MountOption)[keyof typeof MountOption];

export interface CheckedMount extends Mount {
	option: MountOption;
	given: string;
}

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

type Rule = (candidate: Candidate, params: RuleParams) => string | undefined;

const rootPath = "/";
const separator = "/";

const directoryOptionList: MountOption[] = [
	MountOption.directory,
	MountOption.session,
	MountOption.repository,
	MountOption.output,
];

const identityOf = (path: string): string | undefined => {
	try {
		const stat = statSync(path, { bigint: true });
		return `${stat.dev}:${stat.ino}`;
	} catch {
		return undefined;
	}
};

const realPathOf = (path: string): string | undefined => {
	try {
		return realpathSync(path);
	} catch {
		return undefined;
	}
};

const placeOf = (path: string): Place | undefined => {
	const realPath = realPathOf(path);
	const identity = realPath === undefined ? undefined : identityOf(realPath);
	if (realPath === undefined || identity === undefined) {
		return undefined;
	}
	return { path: realPath, identity };
};

const isDirectory = (path: string): boolean => {
	try {
		return statSync(path).isDirectory();
	} catch {
		return false;
	}
};

const partListOf = (path: string): string[] =>
	path.split(separator).filter((part) => part !== "");

const chainOf = (path: string): (string | undefined)[] => {
	const partList = partListOf(path);
	return partList
		.map((_, position) =>
			identityOf(
				`${separator}${partList.slice(0, position + 1).join(separator)}`,
			),
		)
		.concat(identityOf(rootPath));
};

const isInside = (place: Place, protectedPlace: Place): boolean =>
	chainOf(place.path).includes(protectedPlace.identity);

const identityUnder = (place: Place, path: string): string | undefined => {
	const realPath = realPathOf(path) ?? "";
	return isWithin(realPath, place.path) ? identityOf(realPath) : undefined;
};

const isAncestorOf = (place: Place, protectedPlace: Place): boolean => {
	const partList = partListOf(protectedPlace.path);
	return (
		place.identity === protectedPlace.identity ||
		partList.some(
			(_, position) =>
				identityUnder(place, join(place.path, ...partList.slice(position))) ===
				protectedPlace.identity,
		)
	);
};

const homePlaceListOf = (): Place[] =>
	[(process.env.HOME ?? "").trim(), userInfo().homedir]
		.filter((path) => path !== "")
		.flatMap((path) => placeOf(path) ?? []);

const credentialPlaceListOf = (homeList: Place[]): Place[] =>
	homeList.flatMap((home) =>
		credentialDirectoryList.flatMap(
			(name) => placeOf(join(home.path, name)) ?? [],
		),
	);

const sourceDetailOf = (candidate: Candidate): Record<string, string> => ({
	option: candidate.option,
	source: candidate.given,
	realPath: candidate.place?.path ?? "",
});

const requireDirectory: Rule = (candidate) =>
	directoryOptionList.includes(candidate.option) &&
	!isDirectory(candidate.place?.path ?? "")
		? ErrorCode.mountSourceNotDirectory
		: undefined;

const requireNoRoot: Rule = (candidate) =>
	candidate.place?.identity === identityOf(rootPath)
		? ErrorCode.mountRootSource
		: undefined;

const requireNoHome: Rule = (candidate) => {
	const place = candidate.place;
	return place !== undefined &&
		homePlaceListOf().some((home) => isAncestorOf(place, home))
		? ErrorCode.mountHomeSource
		: undefined;
};

const requireNoCredential: Rule = (candidate) => {
	const place = candidate.place;
	if (place === undefined || !isDirectory(place.path)) {
		return undefined;
	}
	return credentialPlaceListOf(homePlaceListOf()).some(
		(credential) =>
			isInside(place, credential) || isAncestorOf(place, credential),
	)
		? ErrorCode.mountCredentialSource
		: undefined;
};

const requireNoWritable: Rule = (candidate: Candidate, params: RuleParams) => {
	const place = candidate.place;
	if (place === undefined || candidate.mode !== MountMode.readOnly) {
		return undefined;
	}
	return params.candidateList.some(
		(other, position) =>
			position !== params.position &&
			other.mode === MountMode.readWrite &&
			other.place !== undefined &&
			isInside(place, other.place),
	)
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

const candidateOf = (mount: CheckedMount): Candidate => ({
	...mount,
	target:
		mount.option === MountOption.mount
			? mountTargetOf(mount.target)
			: mount.target,
	place: placeOf(resolve(mount.source)),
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
];

const mountListOf = (params: ContainerPlatformParams): CheckedMount[] => [
	...params.mounts.map((mount) => ({
		...mount,
		option: MountOption.mount,
		given: mount.source,
	})),
	{
		option: MountOption.directory,
		given: params.directory,
		source: params.directory,
		target: MountTarget.directory,
		mode: MountMode.readWrite,
	},
	{
		option: MountOption.session,
		given: params.session,
		source: params.session,
		target: MountTarget.session,
		mode: MountMode.readWrite,
	},
	...ownMountListOf(params),
];

const requireCandidate = (candidate: Candidate, params: RuleParams): void => {
	if (candidate.place === undefined) {
		throw new ContainerError(ErrorCode.mountSourceMissing, {
			detail: { option: candidate.option, source: candidate.given },
		});
	}
	for (const rule of sourceRuleList) {
		const code = rule(candidate, params);
		if (code !== undefined) {
			throw new ContainerError(code, { detail: sourceDetailOf(candidate) });
		}
	}
};

export const checkedMountListOf = (
	params: ContainerPlatformParams,
): CheckedMount[] => {
	const candidateList = mountListOf(params).map(candidateOf);
	for (const [position, candidate] of candidateList.entries()) {
		requireCandidate(candidate, { candidateList, position });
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
	mountList.flatMap((mount) => [
		"--mount",
		[
			"type=bind",
			quote(`source=${mount.source}`),
			quote(`target=${mount.target}`),
			`readonly=${mount.mode === MountMode.readOnly}`,
		].join(","),
	]);
