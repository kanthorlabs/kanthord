import { Readable, Writable } from "node:stream";
import { z } from "zod";
import { withMethod } from "../method.ts";
import { hasControlCharacter, hasWhitespace, Text } from "../text.ts";
import {
	isWithin,
	ModelReference,
	MountTarget,
	Name,
	OptionText,
	RepositoryCopy,
	VariableList,
} from "./agent.ts";
import {
	CpuLimit,
	DirectoryKind,
	ImageWorkDirectory,
	MemoryLimitMegabyte,
} from "./container.ts";
import { type Output, type OutputDefinition, Pathname } from "./output.ts";
import { AbsolutePath } from "./path.ts";
import { RecordDefinition } from "./record.ts";
import { WebUrl } from "./url.ts";

export interface Runnable<I, O> {
	start(): Promise<void>;
	run(input: I): Promise<O>;
	stop(): Promise<void>;
}

export interface Agent<T> extends Runnable<RunInput, T> {}

export const PlatformKind = {
	container: "container",
} as const;
export type PlatformKind = (typeof PlatformKind)[keyof typeof PlatformKind];

export interface Platform extends Runnable<string, CommandOutput> {
	readonly kind: PlatformKind;
	agent(params: AgentParams<never>): Agent<undefined>;
	agent<T extends Output>(params: AgentParams<T>): Agent<T>;
	read(path: string): Promise<Buffer>;
}

export const Platform = withMethod<Platform>([
	"start",
	"run",
	"stop",
	"agent",
	"read",
]);

export interface AgentParams<T extends Output> {
	output?: OutputDefinition<T>;
}

export const AgentParams = z.object({
	output: RecordDefinition.optional(),
});

export const ThinkingLevel = z.enum([
	"off",
	"minimal",
	"low",
	"medium",
	"high",
	"xhigh",
	"max",
]);
export type ThinkingLevel = z.infer<typeof ThinkingLevel>;

export const CredentialKind = {
	file: "file",
} as const;
export type CredentialKind =
	(typeof CredentialKind)[keyof typeof CredentialKind];

export const FileCredential = z.strictObject({
	kind: z.literal(CredentialKind.file),
	path: AbsolutePath,
});
export type FileCredential = z.infer<typeof FileCredential>;

export const LlmCredential = z.discriminatedUnion("kind", [FileCredential]);
export type LlmCredential = z.infer<typeof LlmCredential>;

export const Llm = z.strictObject({
	model: ModelReference,
	thinking: ThinkingLevel,
	variables: VariableList,
	base_url: WebUrl.optional(),
	credential: LlmCredential.optional(),
	cost_limit_usd: z.number().positive().optional(),
});
export type Llm = z.infer<typeof Llm>;

const thinkingSeparator = ":";

export interface ModelLevel {
	model: string;
	thinking: ThinkingLevel;
}

const modelLevelOf = (text: string): ModelLevel | undefined => {
	const position = text.lastIndexOf(thinkingSeparator);
	const model = ModelReference.safeParse(text.slice(0, position));
	const thinking = ThinkingLevel.safeParse(text.slice(position + 1));
	return position >= 0 &&
		!hasWhitespace(text) &&
		!hasControlCharacter(text) &&
		model.success &&
		thinking.success
		? { model: model.data, thinking: thinking.data }
		: undefined;
};

export const ModelText = OptionText.refine(
	(text) => modelLevelOf(text) !== undefined,
	{ error: "malformed_model" },
);

export const ModelLevel = OptionText.transform((text, context): ModelLevel => {
	const level = modelLevelOf(text);
	if (level === undefined) {
		context.issues.push({
			code: "custom",
			message: "malformed_model",
			input: text,
		});
		return z.NEVER;
	}
	return level;
});

export const modelTextOf = (value: ModelLevel): string => {
	const input = z.parse(
		z.object({ model: ModelReference, thinking: ThinkingLevel }),
		value,
	);
	return `${input.model}${thinkingSeparator}${input.thinking}`;
};

const isBelowCredential = (path: string): boolean =>
	path !== MountTarget.credential &&
	isWithin(z.parse(Text, path), MountTarget.credential);

export const ContainerLlm = Llm.extend({
	credential: FileCredential.extend({
		path: AbsolutePath.refine(isBelowCredential, { error: "outside_mount" }),
	}).optional(),
});

export const platformSchema = {
	[PlatformKind.container]: z.looseObject({ llm: ContainerLlm }),
} satisfies Record<PlatformKind, z.ZodType>;

export const RunInput = z.strictObject({
	prompt: OptionText,
	llm: Llm,
	output: Pathname.optional(),
	message: z.instanceof(Readable).optional(),
	event: z.instanceof(Writable).optional(),
});
export type RunInput = z.infer<typeof RunInput>;

export interface CommandOutput {
	exitCode: number;
	stdout: string;
	stderr: string;
	cutByteCount: number;
	durationMs: number;
}

export const WorkDirectory = z.discriminatedUnion("kind", [
	z.strictObject({ kind: z.literal(DirectoryKind.mount), path: AbsolutePath }),
	ImageWorkDirectory,
]);
export type WorkDirectory = z.infer<typeof WorkDirectory>;

export const PlatformParams = z.strictObject({
	name: Name,
	repository: RepositoryCopy,
	directory: WorkDirectory,
	output: AbsolutePath,
	session: AbsolutePath,
	memoryLimitMegabyte: MemoryLimitMegabyte.optional(),
	cpuLimit: CpuLimit.optional(),
});
export type PlatformParams = z.infer<typeof PlatformParams>;

export const READ_LIMIT_BYTE = 100 * 1024 * 1024;

export interface PlatformFactory {
	ready(): Promise<PlatformKind>;
	create(kind: PlatformKind, params: PlatformParams): Platform;
}

export const PlatformFactory = withMethod<PlatformFactory>(["ready", "create"]);
