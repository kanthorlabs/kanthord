import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { imageVariable } from "@kanthord/contracts/src/v1/agent.ts";
import { newId } from "@kanthord/contracts/src/v1/id.ts";
import { writeRecord } from "@kanthord/contracts/src/v1/record.ts";
import { writeRuntime } from "@kanthord/contracts/src/v1/runtime.ts";
import { TaskStatus, taskDefinition } from "@kanthord/contracts/src/v1/task.ts";
import { z } from "zod";
import type { ScenarioTask } from "./contract.ts";
import type { Prepared } from "./prepare.ts";
import { runProgram } from "./program.ts";
import { bindingOf, makeRemote, requireAtPosition } from "./remote.ts";

export interface ExecutionParams {
	prepared: Prepared;
	client: string;
	directory: string;
}

export interface Started {
	taskId: string;
	executionId: string;
}

interface TaskParams {
	root: string;
	task: ScenarioTask;
	binding: string;
}

const clientCommand = resolve(
	import.meta.dirname,
	"..",
	"..",
	"client",
	"src",
	"command.ts",
);
const clientDirectory = "client";
const rootDirectory = "root";

const ClientValue = z.looseObject({
	mission: z.looseObject({}),
	platform: z.looseObject({ container: z.looseObject({}).optional() }),
});

const ExecutionLine = z.looseObject({
	task_id: z.string(),
	execution_id: z.string(),
});

const configTextOf = (text: string, prepared: Prepared): string => {
	const value = ClientValue.parse(JSON.parse(text));
	const platform =
		prepared.container === undefined
			? value.platform
			: {
					...value.platform,
					container: { ...value.platform.container, ...prepared.container },
				};
	return `${JSON.stringify(
		{
			...value,
			directory: clientDirectory,
			mission: { ...value.mission, root: rootDirectory },
			platform,
		},
		null,
		"\t",
	)}\n`;
};

const writeTask = async (params: TaskParams): Promise<string> => {
	const id = newId("task");
	const directory = join(params.root, "task", id);
	await mkdir(directory, { recursive: true });
	await writeFile(
		join(directory, "record.md"),
		writeRecord(taskDefinition, {
			id,
			...params.task,
			bindings: { repository: params.binding },
		}),
	);
	await writeFile(
		join(directory, "runtime.json"),
		writeRuntime({ status: TaskStatus.available, message: [] }),
	);
	return id;
};

const startedOf = (stdout: string): Started | undefined => {
	const line = stdout
		.split("\n")
		.map((item) => item.trim())
		.find((item) => item.startsWith("{"));
	const parsed = ExecutionLine.safeParse(JSON.parse(line ?? "null"));
	return parsed.success
		? { taskId: parsed.data.task_id, executionId: parsed.data.execution_id }
		: undefined;
};

export const execute = async (params: ExecutionParams): Promise<Started> => {
	const prepared = params.prepared;
	const remote = join(params.directory, "remote.git");
	await mkdir(params.directory, { recursive: true });
	await makeRemote({
		source: prepared.source.source,
		ref: prepared.source.ref,
		position: prepared.position,
		remote,
	});
	await requireAtPosition(remote, prepared.position);
	await writeTask({
		root: join(params.directory, rootDirectory),
		task: prepared.task,
		binding: bindingOf(remote),
	});
	const config = join(params.directory, "client.json");
	await writeFile(config, configTextOf(params.client, prepared));
	const ran = await runProgram(
		process.execPath,
		[clientCommand, "run", "--config", config],
		{ env: { ...process.env, [imageVariable]: prepared.image.agent } },
	);
	process.stderr.write(ran.stderr);
	const started = startedOf(ran.stdout);
	if (ran.status !== 0 || started === undefined) {
		throw new Error(
			`client run ended with the status ${ran.status} and no execution`,
		);
	}
	return started;
};
