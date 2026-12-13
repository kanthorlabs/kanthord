import { KanthordError } from "@kanthord/contracts/src/error.ts";
import { Text, toLine } from "@kanthord/contracts/src/text.ts";
import { ExitCode } from "@kanthord/contracts/src/v1/agent.ts";
import { z } from "zod";

export class UsageError extends Error {}

export const SessionStatus = {
	settled: 0,
	error: 65,
} as const;

export const usage = [
	"Usage:",
	"  agent image",
	"  agent run [--name <name>] [--mount <source>:<target>[:ro|:rw]]... [--env <name>]... [--network <name>] [--message] [--base-url <url>] --model <provider>/<model> --directory <directory> --session <directory> [--] <prompt>",
	"  agent stop <name>",
].join("\n");

const Stream = z.custom<NodeJS.WriteStream>(
	(value) =>
		typeof value === "object" &&
		value !== null &&
		"write" in value &&
		typeof value.write === "function",
);

export const write = (
	stream: NodeJS.WriteStream,
	text: string,
): Promise<void> => {
	const output = z.parse(Stream, stream);
	const input = z.parse(Text, text);
	return new Promise((settle) => {
		output.write(input, () => settle());
	});
};

export const writeText = (
	stream: NodeJS.WriteStream,
	text: string,
): Promise<void> => write(z.parse(Stream, stream), `${z.parse(Text, text)}\n`);

const lineOf = (error: KanthordError): string => {
	const note =
		Object.keys(error.detail).length === 0
			? ""
			: ` ${toLine(JSON.stringify(error.detail))}`;
	return `${error.code}${note}`;
};

export const report = async (error: unknown): Promise<number> => {
	z.parse(z.unknown(), error);
	if (error instanceof UsageError) {
		await writeText(process.stderr, usage);
		return ExitCode.usage;
	}
	if (error instanceof KanthordError) {
		await writeText(process.stderr, lineOf(error));
		return ExitCode.error;
	}
	throw error;
};
