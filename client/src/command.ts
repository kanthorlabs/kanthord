import { parseArgs } from "node:util";
import { KanthordError } from "@kanthord/contracts/src/error.ts";
import { TaskStatus } from "@kanthord/contracts/src/v1/task.ts";
import { z } from "zod";
import {
	ClientMode,
	type MessagedTask,
	messageTask,
	type PausedTask,
	pauseTask,
	runClient,
} from "./client.ts";
import {
	type DetachedClient,
	detachClient,
	type StoppedClient,
	stopClient,
} from "./client-detach.ts";
import { report } from "./output.ts";

const ExitCode = {
	done: 0,
	error: 1,
	usage: 2,
} as const;

const usage = [
	"Usage:",
	"  client run --config <file>",
	"  client serve --config <file> [--detach]",
	"  client stop --config <file>",
	"  client pause --config <file> <task>",
	"  client message --config <file> <task> [--] <text>",
].join("\n");

const Config = z.string().trim().min(1);
const NoDetach = z.undefined();

const Argument = z.discriminatedUnion("name", [
	z.strictObject({
		name: z.literal("run"),
		command: z.tuple([z.literal("run")]),
		config: Config,
		detach: NoDetach,
	}),
	z.strictObject({
		name: z.literal("serve"),
		command: z.tuple([z.literal("serve")]),
		config: Config,
		detach: z.boolean().optional(),
	}),
	z.strictObject({
		name: z.literal("stop"),
		command: z.tuple([z.literal("stop")]),
		config: Config,
		detach: NoDetach,
	}),
	z.strictObject({
		name: z.literal("pause"),
		command: z.tuple([z.literal("pause"), z.string().trim().min(1)]),
		config: Config,
		detach: NoDetach,
	}),
	z.strictObject({
		name: z.literal("message"),
		command: z.tuple([
			z.literal("message"),
			z.string().trim().min(1),
			z.string(),
		]),
		config: Config,
		detach: NoDetach,
	}),
]);
type Argument = z.infer<typeof Argument>;

const statusNameByValue = new Map<number, string>(
	Object.entries(TaskStatus).map(([name, value]) => [value, name]),
);

const ignore = (): undefined => undefined;

const parsedOf = (argumentList: string[]): unknown => {
	try {
		const { values: option, positionals: positionalList } = parseArgs({
			args: argumentList,
			options: {
				config: { type: "string" },
				detach: { type: "boolean" },
			},
			strict: true,
			allowPositionals: true,
		});
		return {
			name: positionalList[0],
			command: positionalList,
			config: option.config,
			detach: option.detach,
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

const writeJson = (value: Record<string, unknown>): void => {
	process.stdout.write(`${JSON.stringify(value)}\n`);
};

const writePaused = (paused: PausedTask): number => {
	writeJson({
		task_id: paused.taskId,
		status: statusNameByValue.get(paused.status),
	});
	return ExitCode.done;
};

const writeMessaged = (messaged: MessagedTask): number => {
	writeJson({
		task_id: messaged.taskId,
		execution_id: messaged.executionId,
		message_id: messaged.messageId,
	});
	return ExitCode.done;
};

const writeStopped = (stopped: StoppedClient): number => {
	writeJson(
		stopped.pid === undefined
			? { status: "not_running" }
			: { pid: stopped.pid, status: "stopped" },
	);
	return ExitCode.done;
};

const writeDetached = (detached: DetachedClient): number => {
	if (detached.pid === undefined) {
		process.stderr.write(detached.error);
		return ExitCode.error;
	}
	writeJson({ pid: detached.pid });
	return ExitCode.done;
};

const serve = async (config: string, isDetached: boolean): Promise<number> => {
	if (!isDetached) {
		return runClient(config, ClientMode.serve);
	}
	return writeDetached(await detachClient(config, process.argv[1] ?? ""));
};

const run = async (argument: Argument): Promise<number> => {
	if (argument.name === "run") {
		return runClient(argument.config, ClientMode.run);
	}
	if (argument.name === "serve") {
		return serve(argument.config, argument.detach === true);
	}
	if (argument.name === "stop") {
		return writeStopped(await stopClient(argument.config));
	}
	if (argument.name === "message") {
		const [, taskId, text] = argument.command;
		return writeMessaged(await messageTask(argument.config, { taskId, text }));
	}
	return writePaused(await pauseTask(argument.config, argument.command[1]));
};

const main = async (): Promise<number> => {
	process.stdout.on("error", ignore);
	process.stderr.on("error", ignore);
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
