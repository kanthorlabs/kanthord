import { parseArgs } from "node:util";
import { KanthordError } from "@kanthord/contracts/src/error.ts";
import { z } from "zod";
import { runClient } from "./client.ts";
import { report } from "./output.ts";

const ExitCode = {
	done: 0,
	error: 1,
	usage: 2,
} as const;

const usage = ["Usage:", "  client run --config <file>"].join("\n");

const Argument = z.strictObject({
	command: z.tuple([z.literal("run")]),
	config: z.string().trim().min(1),
});

const parsedOf = (argumentList: string[]): unknown => {
	try {
		const { values: option, positionals: positionalList } = parseArgs({
			args: argumentList,
			options: { config: { type: "string" } },
			strict: true,
			allowPositionals: true,
		});
		return { command: positionalList, config: option.config };
	} catch {
		return undefined;
	}
};

const reportedOf = (error: unknown): number => {
	if (!(error instanceof KanthordError || error instanceof AggregateError)) {
		throw error;
	}
	report(error);
	return ExitCode.error;
};

const main = async (): Promise<number> => {
	const argument = Argument.safeParse(parsedOf(process.argv.slice(2)));
	if (!argument.success) {
		process.stderr.write(`${usage}\n`);
		return ExitCode.usage;
	}
	try {
		return await runClient(argument.data.config);
	} catch (error) {
		return reportedOf(error);
	}
};

process.exitCode = await main();
