import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { imageVariable } from "@kanthord/contracts/src/v1/agent.ts";
import type { WorkerKind } from "@kanthord/contracts/src/v1/client.ts";
import { newId } from "@kanthord/contracts/src/v1/id.ts";
import { ModelLevel } from "@kanthord/contracts/src/v1/platform.ts";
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
	task?: ScenarioTask;
	model?: string;
	workflow?: WorkerKind;
	signal?: AbortSignal;
}

export interface Started {
	taskId: string;
	executionId: string;
}

interface Ended {
	status: number | null;
	started: Started | undefined;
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
	llm: z.looseObject({}),
	worker: z.array(z.unknown()),
	platform: z.looseObject({ container: z.looseObject({}).optional() }),
});
type ClientValue = z.infer<typeof ClientValue>;

const ExecutionLine = z.looseObject({
	task_id: z.string(),
	execution_id: z.string(),
});

const llmOf = (value: ClientValue, model: string | undefined) =>
	model === undefined
		? value.llm
		: { ...value.llm, ...ModelLevel.parse(model) };

const workerOf = (value: ClientValue, workflow: WorkerKind | undefined) =>
	workflow === undefined
		? value.worker
		: [{ kind: workflow, selector: { worker: workflow } }];

const configTextOf = (text: string, params: ExecutionParams): string => {
	const value = ClientValue.parse(JSON.parse(text));
	const prepared = params.prepared;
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
			llm: llmOf(value, params.model),
			worker: workerOf(value, params.workflow),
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
	const parsed = ExecutionLine.safeParse(jsonOrNull(line));
	return parsed.success
		? { taskId: parsed.data.task_id, executionId: parsed.data.execution_id }
		: undefined;
};

const jsonOrNull = (text: string | undefined): unknown => {
	try {
		return JSON.parse(text ?? "null");
	} catch {
		return null;
	}
};

const endOf = async (params: ExecutionParams): Promise<Ended> => {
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
		task: params.task ?? prepared.task,
		binding: bindingOf(remote),
	});
	const config = join(params.directory, "client.json");
	await writeFile(config, configTextOf(params.client, params));
	const ran = await runProgram(
		process.execPath,
		[clientCommand, "run", "--config", config],
		{
			env: { ...process.env, [imageVariable]: prepared.image.agent },
			signal: params.signal,
		},
	);
	process.stderr.write(ran.stderr);
	return { status: ran.status, started: startedOf(ran.stdout) };
};

export const runExecution = async (
	params: ExecutionParams,
): Promise<Started | undefined> => (await endOf(params)).started;

export const execute = async (params: ExecutionParams): Promise<Started> => {
	const ended = await endOf(params);
	if (ended.status !== 0 || ended.started === undefined) {
		throw new Error(
			`client run ended with the status ${ended.status} and no execution`,
		);
	}
	return ended.started;
};

export const stopClientIn = async (directory: string): Promise<void> => {
	const config = join(z.parse(z.string(), directory), "client.json");
	await runProgram(process.execPath, [
		clientCommand,
		"stop",
		"--config",
		config,
	]);
};
