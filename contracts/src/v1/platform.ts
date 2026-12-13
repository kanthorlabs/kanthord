import { Readable, Writable } from "node:stream";
import { z } from "zod";
import { withMethod } from "../method.ts";
import {
	ModelReference,
	Name,
	OptionText,
	RepositoryCopy,
	VariableList,
} from "./agent.ts";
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

export const Llm = z.strictObject({
	model: ModelReference,
	variables: VariableList,
	base_url: WebUrl.optional(),
});
export type Llm = z.infer<typeof Llm>;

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

export const PlatformParams = z.strictObject({
	name: Name,
	repository: RepositoryCopy,
	directory: AbsolutePath,
	output: AbsolutePath,
	session: AbsolutePath,
});
export type PlatformParams = z.infer<typeof PlatformParams>;

export const READ_LIMIT_BYTE = 100 * 1024 * 1024;

export interface PlatformFactory {
	ready(): Promise<PlatformKind>;
	create(kind: PlatformKind, params: PlatformParams): Platform;
}

export const PlatformFactory = withMethod<PlatformFactory>(["ready", "create"]);
