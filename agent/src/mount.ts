import { realpathSync, statSync } from "node:fs";
import { userInfo } from "node:os";
import { join, posix, resolve } from "node:path";
import {
	AgentError,
	ContainerError,
	credentialDirectoryList,
	ErrorCode,
	imageLinkByPath,
	type Mount,
	MountMode,
	MountTarget,
	type RunInput,
	stateDirectoryParent,
	stateDirectoryPrefix,
	systemAgentTargetList,
} from "@kanthord/contracts/src/v1/agent.ts";

const MountOption = {
	mount: "mount",
	modelFile: "models",
	directory: "directory",
	session: "session",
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
	givenTarget: string;
	place: Place | undefined;
}

interface RuleParams {
	input: RunInput;
	candidateList: Candidate[];
	position: number;
}

type Rule = (candidate: Candidate, params: RuleParams) => string | undefined;

const rootPath = "/";
const separator = "/";
const missingModelFileReason = "the models file does not exist";

const directoryOptionList: MountOption[] = [
	MountOption.directory,
	MountOption.session,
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

const isWithin = (path: string, parent: string): boolean =>
	path === parent ||
	path.startsWith(parent === separator ? parent : `${parent}${separator}`);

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

const targetOf = (text: string): string => {
	const partList: string[] = [];
	for (const part of partListOf(text)) {
		if (part === "..") {
			partList.pop();
		}
		if (part !== "." && part !== "..") {
			partList.push(part);
		}
		const link = imageLinkByPath.get(`${separator}${partList.join(separator)}`);
		if (link !== undefined) {
			partList.splice(0, partList.length, ...partListOf(link));
		}
	}
	return `${separator}${partList.join(separator)}`;
};

const isOverlapping = (first: string, second: string): boolean =>
	isWithin(first, second) || isWithin(second, first);

const systemTargetList = systemAgentTargetList.map(targetOf);

const isStateTarget = (target: string): boolean =>
	target === stateDirectoryParent ||
	target.startsWith(posix.join(stateDirectoryParent, stateDirectoryPrefix));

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

const requireNoRootTarget: Rule = (candidate) =>
	candidate.option === MountOption.mount && candidate.target === rootPath
		? ErrorCode.mountRootTarget
		: undefined;

const requireNoOverlap: Rule = (candidate: Candidate, params: RuleParams) =>
	candidate.option === MountOption.mount &&
	params.candidateList
		.slice(0, params.position)
		.some(
			(other) =>
				other.option === MountOption.mount &&
				isOverlapping(other.target, candidate.target),
		)
		? ErrorCode.mountOverlappingTarget
		: undefined;

const requireNoSystemTarget: Rule = (candidate) =>
	candidate.option === MountOption.mount &&
	(isStateTarget(candidate.target) ||
		systemTargetList.some((target) => isOverlapping(target, candidate.target)))
		? ErrorCode.mountSystemAgentTarget
		: undefined;

const sourceRuleList: Rule[] = [
	requireDirectory,
	requireNoRoot,
	requireNoHome,
	requireNoCredential,
	requireNoWritable,
];

const targetRuleList: Rule[] = [
	requireNoRootTarget,
	requireNoOverlap,
	requireNoSystemTarget,
];

const candidateOf = (mount: CheckedMount): Candidate => ({
	...mount,
	givenTarget: mount.target,
	target:
		mount.option === MountOption.mount ? targetOf(mount.target) : mount.target,
	place: placeOf(resolve(mount.source)),
});

const mountListOf = (input: RunInput): CheckedMount[] => [
	...input.mountList.map((mount) => ({
		...mount,
		option: MountOption.mount,
		given: mount.source,
	})),
	{
		option: MountOption.modelFile,
		given: input.modelFile,
		source: input.modelFile,
		target: MountTarget.modelFile,
		mode: MountMode.readOnly,
	},
	{
		option: MountOption.directory,
		given: input.directory,
		source: input.directory,
		target: MountTarget.directory,
		mode: MountMode.readWrite,
	},
	{
		option: MountOption.session,
		given: input.session,
		source: input.session,
		target: MountTarget.session,
		mode: MountMode.readWrite,
	},
];

const missing = (candidate: Candidate, input: RunInput): Error =>
	candidate.option === MountOption.modelFile
		? new AgentError(ErrorCode.modelUnknown, {
				detail: {
					model: `${input.model.provider}/${input.model.id}`,
					reason: missingModelFileReason,
				},
			})
		: new ContainerError(ErrorCode.mountSourceMissing, {
				detail: { option: candidate.option, source: candidate.given },
			});

const requireCandidate = (candidate: Candidate, params: RuleParams): void => {
	if (candidate.place === undefined) {
		throw missing(candidate, params.input);
	}
	for (const rule of sourceRuleList) {
		const code = rule(candidate, params);
		if (code !== undefined) {
			throw new ContainerError(code, { detail: sourceDetailOf(candidate) });
		}
	}
	for (const rule of targetRuleList) {
		const code = rule(candidate, params);
		if (code !== undefined) {
			throw new ContainerError(code, {
				detail: { option: candidate.option, target: candidate.givenTarget },
			});
		}
	}
};

export const checkedMountListOf = (input: RunInput): CheckedMount[] => {
	const candidateList = mountListOf(input).map(candidateOf);
	for (const [position, candidate] of candidateList.entries()) {
		requireCandidate(candidate, { input, candidateList, position });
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
