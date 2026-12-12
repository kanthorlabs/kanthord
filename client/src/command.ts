import { parseArgs } from "node:util";
import { KanthordError } from "@kanthord/contracts/src/error.ts";
import { TaskStatus } from "@kanthord/contracts/src/v1/task.ts";
import { z } from "zod";
import { type PausedTask, pauseTask, runClient } from "./client.ts";
import { report } from "./output.ts";

const ExitCode = {
	done: 0,
	error: 1,
	usage: 2,
} as const;

const usage = [
	"Usage:",
	"  client run --config <file>",
	"  client pause --config <file> <task>",
].join("\n");

const Config = z.string().trim().min(1);

const Argument = z.discriminatedUnion("name", [
	z.strictObject({
		name: z.literal("run"),
		command: z.tuple([z.literal("run")]),
		config: Config,
	}),
	z.strictObject({
		name: z.literal("pause"),
		command: z.tuple([z.literal("pause"), z.string().trim().min(1)]),
		config: Config,
	}),
]);
type Argument = z.infer<typeof Argument>;

const statusNameByValue = new Map<number, string>(
	Object.entries(TaskStatus).map(([name, value]) => [value, name]),
);

const parsedOf = (argumentList: string[]): unknown => {
	try {
		const { values: option, positionals: positionalList } = parseArgs({
			args: argumentList,
			options: { config: { type: "string" } },
			strict: true,
			allowPositionals: true,
		});
		return {
			name: positionalList[0],
			command: positionalList,
			config: option.config,
		};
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

const writePaused = (paused: PausedTask): number => {
	process.stdout.write(
		`${JSON.stringify({
			task_id: paused.taskId,
			status: statusNameByValue.get(paused.status),
		})}\n`,
	);
	return ExitCode.done;
};

const run = async (argument: Argument): Promise<number> => {
	if (argument.name === "run") {
		return runClient(argument.config);
	}
	return writePaused(await pauseTask(argument.config, argument.command[1]));
};

const main = async (): Promise<number> => {
	const argument = Argument.safeParse(parsedOf(process.argv.slice(2)));
	if (!argument.success) {
		process.stderr.write(`${usage}\n`);
		return ExitCode.usage;
	}
	try {
		return await run(argument.data);
	} catch (error) {
		return reportedOf(error);
	}
};

process.exitCode = await main();
