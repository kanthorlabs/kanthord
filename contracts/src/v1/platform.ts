import { Readable, Writable } from "node:stream";
import { z } from "zod";
import { ModelReference, OptionText, VariableList } from "./agent.ts";
import { type Output, type OutputDefinition, Pathname } from "./output.ts";
import { WebUrl } from "./url.ts";

export interface Runnable<I, O> {
	start(): Promise<void>;
	run(input: I): Promise<O>;
	stop(): Promise<void>;
}

export interface Agent<T> extends Runnable<RunInput, T> {}

export interface Platform extends Runnable<string, CommandOutput> {
	agent(params: AgentParams<never>): Agent<undefined>;
	agent<T extends Output>(params: AgentParams<T>): Agent<T>;
	read(path: string): Promise<Buffer>;
}

export interface AgentParams<T extends Output> {
	output?: OutputDefinition<T>;
}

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
