import { KanthordError } from "@kanthord/contracts/src/error.ts";
import { toLine } from "@kanthord/contracts/src/text.ts";
import { ExitCode } from "@kanthord/contracts/src/v1/agent.ts";

export class UsageError extends Error {}

export const usage = [
	"Usage:",
	"  agent image",
	"  agent run [--name <name>] [--mount <source>:<target>[:rw]]... [--network <name>] -- <agent command>",
	"  agent stop <name>",
	"  agent prompt --model <provider>/<model> --models <file> --directory <directory> --session <directory> <prompt>",
].join("\n");

export const writeText = (
	stream: NodeJS.WriteStream,
	text: string,
): Promise<void> =>
	new Promise((settle) => {
		stream.write(`${text}\n`, () => settle());
	});

const lineOf = (error: KanthordError): string => {
	const note =
		Object.keys(error.detail).length === 0
			? ""
			: ` ${toLine(JSON.stringify(error.detail))}`;
	return `${error.code}${note}`;
};

export const report = async (error: unknown): Promise<number> => {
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
