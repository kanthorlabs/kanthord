import { posix } from "node:path";
import { z } from "zod";
import { KanthordError } from "../error.ts";
import { digit, isEvery, letter } from "../text.ts";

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
	containerRequired: "error.agent.container.required",
	modelUnknown: "error.agent.model.unknown",
	promptFailed: "error.agent.prompt.failed",
	promptStopped: "error.agent.prompt.stopped",
	messageMalformed: "error.agent.message.malformed",
	messageTooLarge: "error.agent.message.too_large",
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
	modelFile: "/config/models.json",
	directory: "/work",
	session: "/session",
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
	MountTarget.modelFile,
	MountTarget.directory,
	MountTarget.session,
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

export interface Mount {
	source: string;
	target: string;
	mode: MountMode;
}

const modeOf = (text: string | undefined): MountMode | undefined => {
	if (text === undefined) {
		return MountMode.readOnly;
	}
	return Object.values(MountMode).find((mode) => mode === text);
};

const mountOf = (text: string): Mount | undefined => {
	const [source = "", target = "", modeText, ...rest] =
		text.split(mountSeparator);
	const mode = modeOf(modeText);
	const isMount =
		source !== "" &&
		posix.isAbsolute(target) &&
		mode !== undefined &&
		rest.length === 0;
	return isMount ? { source, target, mode } : undefined;
};

export const Mount = z
	.string()
	.trim()
	.transform((text, context) => {
		const mount = mountOf(text);
		if (mount === undefined) {
			context.addIssue({ code: "custom", message: ErrorCode.mountMalformed });
			return z.NEVER;
		}
		return mount;
	});

const OptionText = z.string().trim().min(1);

export interface ModelReference {
	provider: string;
	id: string;
}

export const ModelReference = OptionText.transform((text, context) => {
	const separator = text.indexOf(modelSeparator);
	if (separator < 1 || separator === text.length - 1) {
		context.addIssue({ code: "custom", message: "malformed_model" });
		return z.NEVER;
	}
	return {
		provider: text.slice(0, separator),
		id: text.slice(separator + 1),
	};
});

export const RunInput = z.strictObject({
	name: Name.optional(),
	mountList: z.array(Mount),
	variableList: z.array(z.string().trim()),
	network: OptionText.optional(),
	model: ModelReference,
	modelFile: OptionText,
	directory: OptionText,
	session: OptionText,
	message: z.boolean().default(false),
	prompt: OptionText,
});

export type RunInput = z.infer<typeof RunInput>;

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
	Object.values<string>(ErrorCode).includes(text);
