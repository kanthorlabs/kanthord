import { posix } from "node:path";
import { z } from "zod";
import { type ErrorDetail, KanthordError } from "../error.ts";
import {
	digit,
	hasControlCharacter,
	hasWhitespace,
	isEvery,
	isSingleLine,
	letter,
	Text,
} from "../text.ts";
import { idOf } from "./id.ts";
import { AbsolutePath } from "./path.ts";

export class ContainerError extends KanthordError {}

export class AgentError extends KanthordError {}

export const ErrorCode = {
	engineUnavailable: "error.container.engine.unavailable",
	imageMissing: "error.container.image.missing",
	mountMalformed: "error.container.mount.malformed",
	mountSourceMissing: "error.container.mount.source_missing",
	mountSourceNotDirectory: "error.container.mount.source_not_directory",
	mountRootSource: "error.container.mount.root_source",
	mountHomeSource: "error.container.mount.home_source",
	mountCredentialSource: "error.container.mount.credential_source",
	mountWritableSource: "error.container.mount.writable_source",
	mountRootTarget: "error.container.mount.root_target",
	mountOverlappingTarget: "error.container.mount.overlapping_target",
	mountSystemAgentTarget: "error.container.mount.system_agent_target",
	envMalformed: "error.container.env.malformed",
	envMissing: "error.container.env.missing",
	envDuplicate: "error.container.env.duplicate",
	envReserved: "error.container.env.reserved",
	networkUnknown: "error.container.network.unknown",
	nameMalformed: "error.container.name.malformed",
	nameTaken: "error.container.name.taken",
	nameUnknown: "error.container.name.unknown",
	commandKilled: "error.container.command.killed",
	readNotAFile: "error.container.read.not_a_file",
	readTooLarge: "error.container.read.too_large",
	containerRequired: "error.agent.container.required",
	modelUnknown: "error.agent.model.unknown",
	promptFailed: "error.agent.prompt.failed",
	promptStopped: "error.agent.prompt.stopped",
	messageMalformed: "error.agent.message.malformed",
	messageTooLarge: "error.agent.message.too_large",
	runBusy: "error.agent.run.busy",
	runNotStarted: "error.agent.run.not_started",
} as const;

export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode];

export const ExitCode = {
	settled: 0,
	error: 1,
	usage: 2,
} as const;

export type ExitCode = (typeof ExitCode)[keyof typeof ExitCode];

export const defaultImage = "kanthord-agent";
export const imageVariable = "KANTHORD_AGENT_IMAGE";
export const stopLimitSecond = 10;
export const nameMaxLength = 64;
export const messageLineByteLimit = 1024 * 1024;

export const MountMode = {
	readOnly: "ro",
	readWrite: "rw",
} as const;

export type MountMode = (typeof MountMode)[keyof typeof MountMode];

export const MountTarget = {
	directory: "/work",
	session: "/session",
	repository: "/repository",
	output: "/output",
} as const;

export type MountTarget = (typeof MountTarget)[keyof typeof MountTarget];

export const credentialDirectoryList = [
	".ssh",
	".gnupg",
	".aws",
	".azure",
	".config/gcloud",
	".config/gh",
	".kube",
	".docker",
	".pi",
] as const;

export const systemAgentTargetList = [
	"/kanthord",
	"/usr",
	"/bin",
	"/sbin",
	"/lib",
	"/etc",
	"/run",
	"/proc",
	"/dev",
	"/sys",
	MountTarget.directory,
	MountTarget.session,
	MountTarget.repository,
	MountTarget.output,
] as const;

export const stateDirectoryParent = "/tmp";
export const stateDirectoryPrefix = "kanthord-agent-state-";

export const imageLinkByPath: ReadonlyMap<string, string> = new Map([
	["/bin", "/usr/bin"],
	["/sbin", "/usr/sbin"],
	["/lib", "/usr/lib"],
	["/lib64", "/usr/lib64"],
	["/lib32", "/usr/lib32"],
	["/libx32", "/usr/libx32"],
	["/var/run", "/run"],
	["/var/lock", "/run/lock"],
]);

export const reservedVariableNameList = ["HOME", "TMPDIR"] as const;
export const reservedVariablePrefixList = [
	"NODE_",
	"PI_",
	"LD_",
	"BASH_",
] as const;

const mountSeparator = ":";
const separator = "/";
const mountOption = "mount";
const variableOption = "env";
const modelSeparator = "/";
const alphanumeric = `${letter}${digit}`;

const isVariableName = (text: string): boolean =>
	text !== "" &&
	`${letter}_`.includes(text.charAt(0)) &&
	isEvery(text, `${alphanumeric}_`);

export const VariableName = z
	.string()
	.refine(isVariableName, { error: ErrorCode.envMalformed });

const isName = (text: string): boolean =>
	alphanumeric.includes(text.charAt(0)) && isEvery(text, `${alphanumeric}-.`);

export const Name = z
	.string()
	.trim()
	.min(1, { error: ErrorCode.nameMalformed })
	.max(nameMaxLength, { error: ErrorCode.nameMalformed })
	.refine(isName, { error: ErrorCode.nameMalformed });

export type Name = z.infer<typeof Name>;

const mountModeList = [MountMode.readOnly, MountMode.readWrite] as const;

const malformedMount = {
	error: ErrorCode.mountMalformed,
	params: { detail: { option: mountOption } },
};

const isText = (text: string): boolean => text !== "";

const isMountMode = (value: unknown): value is MountMode =>
	mountModeList.some((mode) => mode === value);

export const Mount = z.strictObject({
	source: z.string().trim().refine(isText, malformedMount),
	target: z.string().trim().refine(posix.isAbsolute, malformedMount),
	mode: z.custom<MountMode>(isMountMode, malformedMount),
});

export type Mount = z.infer<typeof Mount>;

interface MountField {
	source: string;
	target: string;
	mode: string;
}

const mountPartLimit = 3;

const isMountText = (text: string): boolean =>
	text.split(mountSeparator).length <= mountPartLimit;

const mountFieldOf = (text: string): MountField => {
	const [source = "", target = "", mode = MountMode.readOnly] =
		text.split(mountSeparator);
	return { source, target, mode: mode.trim() };
};

export const MountText = z
	.string()
	.trim()
	.refine(isMountText, malformedMount)
	.transform(mountFieldOf)
	.pipe(Mount);

const partListOf = (path: string): string[] =>
	path.split(separator).filter((part) => part !== "");

export const mountTargetOf = (text: string): string => {
	const input = z.parse(Text, text);
	const partList: string[] = [];
	for (const part of partListOf(input)) {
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

export const isWithin = (path: string, parent: string): boolean => {
	const input = z.parse(Text, path);
	const container = z.parse(Text, parent);
	return (
		input === container ||
		input.startsWith(
			container === separator ? container : `${container}${separator}`,
		)
	);
};

const isOverlapping = (first: string, second: string): boolean =>
	isWithin(first, second) || isWithin(second, first);

const systemTargetList = systemAgentTargetList.map(mountTargetOf);

const isStateTarget = (target: string): boolean =>
	target === stateDirectoryParent ||
	target.startsWith(posix.join(stateDirectoryParent, stateDirectoryPrefix));

type TargetRule = (target: string, earlierList: string[]) => boolean;

interface MountTargetRule {
	code: ErrorCode;
	isBroken: TargetRule;
}

const mountTargetRuleList: MountTargetRule[] = [
	{
		code: ErrorCode.mountRootTarget,
		isBroken: (target) => target === separator,
	},
	{
		code: ErrorCode.mountOverlappingTarget,
		isBroken: (target: string, earlierList: string[]) =>
			earlierList.some((earlier) => isOverlapping(earlier, target)),
	},
	{
		code: ErrorCode.mountSystemAgentTarget,
		isBroken: (target) =>
			isStateTarget(target) ||
			systemTargetList.some((system) => isOverlapping(system, target)),
	},
];

export const MountList = z.array(Mount).check((context) => {
	const targetList = context.value.map((mount) => mountTargetOf(mount.target));
	for (const [position, mount] of context.value.entries()) {
		const target = targetList[position] ?? "";
		const rule = mountTargetRuleList.find((item) =>
			item.isBroken(target, targetList.slice(0, position)),
		);
		if (rule !== undefined) {
			context.issues.push({
				code: "custom",
				message: rule.code,
				input: context.value,
				path: [position],
				params: { detail: { option: mountOption, target: mount.target } },
			});
			return;
		}
	}
});

export const OptionText = z.string().trim().min(1);

export interface ModelPart {
	provider: string;
	id: string;
}

const isModelReference = (text: string): boolean => {
	const position = text.indexOf(modelSeparator);
	return position >= 1 && position < text.length - 1;
};

export const ModelReference = OptionText.refine(isModelReference, {
	error: "malformed_model",
});

export const modelPartOf = (text: string): ModelPart => {
	const input = z.parse(Text, text);
	const position = input.indexOf(modelSeparator);
	return { provider: input.slice(0, position), id: input.slice(position + 1) };
};

const isReservedVariable = (name: string): boolean =>
	reservedVariableNameList.some((reserved) => reserved === name) ||
	reservedVariablePrefixList.some((prefix) => name.startsWith(prefix));

type VariableRule = (name: string, earlierList: string[]) => boolean;

type VariableDetailOf = (name: string, position: number) => ErrorDetail;

interface VariableNameRule {
	code: ErrorCode;
	isBroken: VariableRule;
	detailOf: VariableDetailOf;
}

export interface VariablePlace extends ErrorDetail {
	option: string;
	position: number;
}

export const variablePlaceOf = (position: number): VariablePlace => ({
	option: variableOption,
	position: z.parse(z.number(), position) + 1,
});

const placeDetailOf: VariableDetailOf = (_, position) =>
	variablePlaceOf(position);

const nameDetailOf: VariableDetailOf = (name) => ({ name });

const variableRuleList: VariableNameRule[] = [
	{
		code: ErrorCode.envMalformed,
		isBroken: (name) => !isVariableName(name),
		detailOf: placeDetailOf,
	},
	{
		code: ErrorCode.envDuplicate,
		isBroken: (name: string, earlierList: string[]) =>
			earlierList.includes(name),
		detailOf: nameDetailOf,
	},
	{
		code: ErrorCode.envReserved,
		isBroken: isReservedVariable,
		detailOf: nameDetailOf,
	},
];

export const VariableList = z.array(z.string().trim()).check((context) => {
	for (const [position, name] of context.value.entries()) {
		const rule = variableRuleList.find((item) =>
			item.isBroken(name, context.value.slice(0, position)),
		);
		if (rule !== undefined) {
			context.issues.push({
				code: "custom",
				message: rule.code,
				input: context.value,
				path: [position],
				params: { detail: rule.detailOf(name, position) },
			});
			return;
		}
	}
});

const isNetworkName = (text: string): boolean =>
	alphanumeric.includes(text.charAt(0)) && isEvery(text, `${alphanumeric}-_.`);

export const NetworkName = OptionText.check((context) => {
	if (!isNetworkName(context.value)) {
		context.issues.push({
			code: "custom",
			message: ErrorCode.networkUnknown,
			input: context.value,
			params: { detail: { network: context.value } },
		});
	}
});

const commitLengthList = [40, 64];

const isCommit = (text: string): boolean =>
	commitLengthList.includes(text.length) && isEvery(text, `${digit}abcdef`);

export const Commit = z.string().refine(isCommit, { message: "not_a_commit" });

export const RepositoryCopy = z.strictObject({
	copy: AbsolutePath,
	commit: Commit,
});

export type RepositoryCopy = z.infer<typeof RepositoryCopy>;

export const gitNameLengthLimit = 200;
export const gitEmailLengthMinimum = 3;
export const gitEmailLengthLimit = 254;
const gitEndCharacter = `.,:;"'\\`;
const gitRefusedCharacter = "<>";
const gitEmailSeparator = "@";

const lengthOf = (text: string): number => [...text].length;

const isGitText = (text: string): boolean =>
	isSingleLine(text) &&
	!hasControlCharacter(text) &&
	![...text].some((character) => gitRefusedCharacter.includes(character)) &&
	!gitEndCharacter.includes(text.charAt(0)) &&
	!gitEndCharacter.includes(text.charAt(text.length - 1));

const isGitName = (text: string): boolean =>
	lengthOf(text) >= 1 &&
	lengthOf(text) <= gitNameLengthLimit &&
	isGitText(text);

const emailPartCount = 2;

const isEmailPartList = (partList: string[]): boolean =>
	partList.length === emailPartCount && partList.every((part) => part !== "");

const isGitEmail = (text: string): boolean =>
	lengthOf(text) >= gitEmailLengthMinimum &&
	lengthOf(text) <= gitEmailLengthLimit &&
	isGitText(text) &&
	!hasWhitespace(text) &&
	isEmailPartList(text.split(gitEmailSeparator));

export const GitIdentity = z.strictObject({
	name: z.string().trim().refine(isGitName, { message: "malformed_git_name" }),
	email: z
		.string()
		.trim()
		.refine(isGitEmail, { message: "malformed_git_email" }),
});

export type GitIdentity = z.infer<typeof GitIdentity>;

export const ContainerPlatformParams = z.strictObject({
	name: Name.optional(),
	directory: OptionText,
	session: OptionText,
	mounts: MountList,
	network: NetworkName.optional(),
	repository: RepositoryCopy.optional(),
	output: AbsolutePath.optional(),
	git: GitIdentity.optional(),
	worker: idOf("worker").optional(),
	timeLimitSecond: z.int().min(1).optional(),
});

export type ContainerPlatformParams = z.infer<typeof ContainerPlatformParams>;

export const StopInput = z.strictObject({
	name: Name,
});

export type StopInput = z.infer<typeof StopInput>;

export const MessageLine = z.strictObject(
	{
		text: z
			.string({ error: ErrorCode.messageMalformed })
			.trim()
			.min(1, { error: ErrorCode.messageMalformed }),
	},
	{ error: ErrorCode.messageMalformed },
);

export type MessageLine = z.infer<typeof MessageLine>;

export const isErrorCode = (text: string): text is ErrorCode =>
	Object.values<string>(ErrorCode).includes(z.parse(Text, text));
