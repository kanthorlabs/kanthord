#!/usr/bin/env node
import { z } from "zod";
import manifest from "../package.json" with { type: "json" };
import { readCommandLine } from "./command-line.ts";
import { readConfig } from "./config/read.ts";
import { exitCodeByErrorCode, type Failure, renderFailure } from "./error.ts";
import { getExecution } from "./execution/get.ts";
import { listExecution } from "./execution/list.ts";
import type { ExecutionEntry } from "./execution/read.ts";
import { executionIdSchema } from "./execution/record.ts";
import { bindModel, bindRepository } from "./project/bind.ts";
import { bindingKindList } from "./project/binding.ts";
import { createProject } from "./project/create.ts";
import { getProject } from "./project/get.ts";
import { listProject } from "./project/list.ts";
import type { ProjectEntry } from "./project/record.ts";
import { renderProjectList } from "./project/render.ts";
import { changeProject } from "./project/status.ts";
import { unbindProject } from "./project/unbind.ts";
import { updateProject } from "./project/update.ts";
import { createRepository } from "./repository/create.ts";
import { getRepository } from "./repository/get.ts";
import { listRepository } from "./repository/list.ts";
import type { RepositoryEntry } from "./repository/record.ts";
import { createTaskList } from "./task/create.ts";
import { getTask } from "./task/get.ts";
import { listTask } from "./task/list.ts";
import type { TaskEntry } from "./task/read.ts";
import {
	applyTaskRequest,
	readTaskRequest,
	type TaskRequest,
} from "./task/request.ts";
import { type UpdateRequest, updateTask } from "./task/update.ts";

const report = (failure: Failure, json: boolean) => {
	const line = json
		? JSON.stringify(failure)
		: `${failure.code}: ${failure.message}`;
	process.stderr.write(`${line}\n`);
	process.exitCode = exitCodeByErrorCode[failure.code];
};

const reportList = (failureList: Failure[], json: boolean) => {
	for (const failure of failureList) report(failure, json);
};

const reportUnexpected = () => {
	report(
		{
			code: "error.cli.internal.unexpected",
			message: "KanthorD failed unexpectedly.",
			detail: {},
		},
		process.argv.includes("--json"),
	);
};

const ignoreClosedPipe = (error: NodeJS.ErrnoException) => {
	if (error.code !== "EPIPE") throw error;
};

const renderJson = (entry: RepositoryEntry) =>
	JSON.stringify("failure" in entry ? { error: entry.failure } : entry.record);

const renderText = (entry: RepositoryEntry) => {
	if ("failure" in entry) return renderFailure(entry.failure);
	const { name, platform, address } = entry.record;
	return `${name}  ${platform}  ${address}`;
};

type ProjectWriteParams = { entryList: ProjectEntry[]; json: boolean };

const writeProjectList = async (
	url: string,
	{ entryList, json }: ProjectWriteParams,
) => {
	const rendered = await renderProjectList(url, { entryList, json });
	if ("failure" in rendered) return report(rendered.failure, json);
	process.stdout.write(rendered.text);
};

const renderTaskJson = (entry: TaskEntry) =>
	JSON.stringify("failure" in entry ? { error: entry.failure } : entry.task);

const renderTaskText = (entry: TaskEntry) => {
	if ("failure" in entry) return renderFailure(entry.failure);
	const { id, name, title, state } = entry.task;
	return `${name}  ${state.status}  ${id}  ${title}`;
};

const renderExecutionJson = (entry: ExecutionEntry) =>
	JSON.stringify(
		"failure" in entry ? { error: entry.failure } : entry.execution,
	);

const renderExecutionText = (entry: ExecutionEntry) => {
	if ("failure" in entry) return renderFailure(entry.failure);
	const { id, worker_id, state } = entry.execution;
	const outcome = state.outcome?.uri ?? "no outcome";
	const error = state.error?.code ?? "no error";
	return `${id}  ${worker_id ?? "no worker"}  ${outcome}  ${error}`;
};

const runRepositoryList = async (
	configFile: string | undefined,
	json: boolean,
) => {
	const read = await readConfig(configFile);
	if ("failure" in read) return report(read.failure, json);
	const listed = await listRepository(read.config.store);
	if ("failure" in listed) return report(listed.failure, json);
	const render = json ? renderJson : renderText;
	const lineList = listed.entryList.map((entry) => `${render(entry)}\n`);
	process.stdout.write(lineList.join(""));
};

type CreateParams = {
	address: string;
	valueByFlag: Record<string, string | undefined>;
	json: boolean;
};

const runRepositoryCreate = async (
	configFile: string | undefined,
	{ address, valueByFlag, json }: CreateParams,
) => {
	const read = await readConfig(configFile);
	if ("failure" in read) return report(read.failure, json);
	const entry = await createRepository(read.config.store, {
		address,
		name: valueByFlag["--name"],
		templateBranch: valueByFlag["--template-branch"],
		templateTitle: valueByFlag["--template-title"],
	});
	if ("failure" in entry) return report(entry.failure, json);
	const render = json ? renderJson : renderText;
	process.stdout.write(`${render(entry)}\n`);
};

type GetParams = { name: string; json: boolean };

const runRepositoryGet = async (
	configFile: string | undefined,
	{ name, json }: GetParams,
) => {
	const read = await readConfig(configFile);
	if ("failure" in read) return report(read.failure, json);
	const entry = await getRepository(read.config.store, name);
	if ("failure" in entry) return report(entry.failure, json);
	const render = json ? renderJson : renderText;
	process.stdout.write(`${render(entry)}\n`);
};

type ProjectCreateParams = { file: string; json: boolean };

const runProjectCreate = async (
	configFile: string | undefined,
	{ file, json }: ProjectCreateParams,
) => {
	const read = await readConfig(configFile);
	if ("failure" in read) return report(read.failure, json);
	const created = await createProject(read.config.store, file);
	if ("failure" in created) return report(created.failure, json);
	await writeProjectList(read.config.store, { entryList: [created], json });
};

const runProjectList = async (
	configFile: string | undefined,
	json: boolean,
) => {
	const read = await readConfig(configFile);
	if ("failure" in read) return report(read.failure, json);
	const listed = await listProject(read.config.store);
	if ("failure" in listed) return report(listed.failure, json);
	const { entryList } = listed;
	await writeProjectList(read.config.store, { entryList, json });
};

type ProjectGetParams = { project: string; json: boolean };

const runProjectGet = async (
	configFile: string | undefined,
	{ project, json }: ProjectGetParams,
) => {
	const read = await readConfig(configFile);
	if ("failure" in read) return report(read.failure, json);
	const entry = await getProject(read.config.store, project);
	if ("failure" in entry) return report(entry.failure, json);
	await writeProjectList(read.config.store, { entryList: [entry], json });
};

type ProjectUpdateParams = { project: string; file: string; json: boolean };

const runProjectUpdate = async (
	configFile: string | undefined,
	{ project, file, json }: ProjectUpdateParams,
) => {
	const read = await readConfig(configFile);
	if ("failure" in read) return report(read.failure, json);
	const request = { project, file };
	const entry = await updateProject(read.config.store, request);
	if ("failure" in entry) return report(entry.failure, json);
	await writeProjectList(read.config.store, { entryList: [entry], json });
};

type ProjectBindParams = {
	argumentList: string[];
	valueByFlag: Record<string, string | undefined>;
	valueListByFlag: Record<string, string[]>;
	json: boolean;
};

const runProjectBind = async (
	configFile: string | undefined,
	{ argumentList, valueByFlag, valueListByFlag, json }: ProjectBindParams,
) => {
	const read = await readConfig(configFile);
	if ("failure" in read) return report(read.failure, json);
	const [project = "", kind, binding = "", target = ""] = argumentList;
	const entry =
		kind === "llm"
			? await bindModel(read.config.store, {
					project,
					binding,
					model: target,
				})
			: await bindRepository(read.config.store, {
					project,
					binding,
					repository: target,
					refBase: valueByFlag["--ref-base"],
					setup: valueListByFlag["--setup"],
					regression: valueListByFlag["--regression"],
				});
	if ("failure" in entry) return report(entry.failure, json);
	await writeProjectList(read.config.store, { entryList: [entry], json });
};

type ProjectUnbindParams = { argumentList: string[]; json: boolean };

const runProjectUnbind = async (
	configFile: string | undefined,
	{ argumentList, json }: ProjectUnbindParams,
) => {
	const read = await readConfig(configFile);
	if ("failure" in read) return report(read.failure, json);
	const [project = "", kind, binding = ""] = argumentList;
	const request = {
		project,
		kind: z.enum(bindingKindList).parse(kind),
		binding,
	};
	const entry = await unbindProject(read.config.store, request);
	if ("failure" in entry) return report(entry.failure, json);
	await writeProjectList(read.config.store, { entryList: [entry], json });
};

type ProjectChangeParams = {
	project: string;
	action: "start" | "stop";
	json: boolean;
};

const runProjectChange = async (
	configFile: string | undefined,
	{ project, action, json }: ProjectChangeParams,
) => {
	const read = await readConfig(configFile);
	if ("failure" in read) return report(read.failure, json);
	const request = { project, command: action };
	const entry = await changeProject(read.config.store, request);
	if ("failure" in entry) return report(entry.failure, json);
	await writeProjectList(read.config.store, { entryList: [entry], json });
};

type TaskCreateParams = {
	fileList: string[];
	valueByFlag: Record<string, string | undefined>;
	json: boolean;
};

const runTaskCreate = async (
	configFile: string | undefined,
	{ fileList, valueByFlag, json }: TaskCreateParams,
) => {
	const read = await readConfig(configFile);
	if ("failure" in read) return report(read.failure, json);
	const created = await createTaskList(read.config.store, {
		fileList,
		project: valueByFlag["--project"] ?? "",
		worker: valueByFlag["--worker"],
		availableAt: valueByFlag["--available-at"],
	});
	if ("failureList" in created) return reportList(created.failureList, json);
	const render = json ? renderTaskJson : renderTaskText;
	const lineList = created.taskList.map((task) => `${render({ task })}\n`);
	process.stdout.write(lineList.join(""));
};

type TaskListParams = {
	valueByFlag: Record<string, string | undefined>;
	json: boolean;
};

const runTaskList = async (
	configFile: string | undefined,
	{ valueByFlag, json }: TaskListParams,
) => {
	const read = await readConfig(configFile);
	if ("failure" in read) return report(read.failure, json);
	const listed = await listTask(read.config.store, {
		project: valueByFlag["--project"],
		status: valueByFlag["--status"],
	});
	if ("failure" in listed) return report(listed.failure, json);
	const render = json ? renderTaskJson : renderTaskText;
	const lineList = listed.entryList.map((entry) => `${render(entry)}\n`);
	process.stdout.write(lineList.join(""));
};

type TaskGetParams = { task: string; json: boolean };

const runTaskGet = async (
	configFile: string | undefined,
	{ task, json }: TaskGetParams,
) => {
	const read = await readConfig(configFile);
	if ("failure" in read) return report(read.failure, json);
	const entry = await getTask(read.config.store, task);
	if ("failure" in entry) return report(entry.failure, json);
	const render = json ? renderTaskJson : renderTaskText;
	process.stdout.write(`${render(entry)}\n`);
};

type TaskChangeParams = { request: TaskRequest; json: boolean };

const runTaskChange = async (
	configFile: string | undefined,
	{ request, json }: TaskChangeParams,
) => {
	const read = await readConfig(configFile);
	if ("failure" in read) return report(read.failure, json);
	const changed = await applyTaskRequest(read.config.store, request);
	const render = json ? renderTaskJson : renderTaskText;
	const lineList = changed.taskList.map((task) => `${render({ task })}\n`);
	process.stdout.write(lineList.join(""));
	if (changed.failure !== undefined) report(changed.failure, json);
};

type TaskUpdateParams = { request: UpdateRequest; json: boolean };

const runTaskUpdate = async (
	configFile: string | undefined,
	{ request, json }: TaskUpdateParams,
) => {
	const read = await readConfig(configFile);
	if ("failure" in read) return report(read.failure, json);
	const updated = await updateTask(read.config.store, request);
	if ("failureList" in updated) return reportList(updated.failureList, json);
	const render = json ? renderTaskJson : renderTaskText;
	process.stdout.write(`${render(updated)}\n`);
};

type ExecutionListParams = { task: string; json: boolean };

const runExecutionList = async (
	configFile: string | undefined,
	{ task, json }: ExecutionListParams,
) => {
	const read = await readConfig(configFile);
	if ("failure" in read) return report(read.failure, json);
	const listed = await listExecution(read.config.store, task);
	if ("failure" in listed) return report(listed.failure, json);
	const render = json ? renderExecutionJson : renderExecutionText;
	const lineList = listed.entryList.map((entry) => `${render(entry)}\n`);
	process.stdout.write(lineList.join(""));
};

type ExecutionGetParams = {
	task: string;
	execution: z.infer<typeof executionIdSchema>;
	json: boolean;
};

const runExecutionGet = async (
	configFile: string | undefined,
	{ task, execution, json }: ExecutionGetParams,
) => {
	const read = await readConfig(configFile);
	if ("failure" in read) return report(read.failure, json);
	const request = { task, execution };
	const entry = await getExecution(read.config.store, request);
	if ("failure" in entry) return report(entry.failure, json);
	const render = json ? renderExecutionJson : renderExecutionText;
	process.stdout.write(`${render(entry)}\n`);
};

const run = async () => {
	const commandLine = readCommandLine();
	const { help, version, json, config, command, usage, failure } = commandLine;
	const { argumentList, valueByFlag, valueListByFlag } = commandLine;
	const [argument = ""] = argumentList;
	if (failure !== undefined) return report(failure, json);
	if (help) return process.stdout.write(usage);
	if (version) return process.stdout.write(`${manifest.version}\n`);
	if (command === "repository create") {
		return runRepositoryCreate(config, {
			address: argument,
			valueByFlag,
			json,
		});
	}
	if (command === "repository list") return runRepositoryList(config, json);
	if (command === "repository get") {
		return runRepositoryGet(config, { name: argument, json });
	}
	if (command === "project create") {
		return runProjectCreate(config, { file: argument, json });
	}
	if (command === "project list") return runProjectList(config, json);
	if (command === "project get") {
		return runProjectGet(config, { project: argument, json });
	}
	if (command === "project update") {
		const [, file = ""] = argumentList;
		return runProjectUpdate(config, { project: argument, file, json });
	}
	if (command === "project bind") {
		return runProjectBind(config, {
			argumentList,
			valueByFlag,
			valueListByFlag,
			json,
		});
	}
	if (command === "project unbind") {
		return runProjectUnbind(config, { argumentList, json });
	}
	if (command === "project start") {
		return runProjectChange(config, {
			project: argument,
			action: "start",
			json,
		});
	}
	if (command === "project stop") {
		return runProjectChange(config, {
			project: argument,
			action: "stop",
			json,
		});
	}
	if (command === "task create") {
		return runTaskCreate(config, {
			fileList: argumentList,
			valueByFlag,
			json,
		});
	}
	if (command === "task list") {
		return runTaskList(config, { valueByFlag, json });
	}
	if (command === "task get") {
		return runTaskGet(config, { task: argument, json });
	}
	if (command === "task update") {
		const [, file] = argumentList;
		const worker = valueByFlag["--worker"];
		const availableAt = valueByFlag["--available-at"];
		const request = { task: argument, file, worker, availableAt };
		return runTaskUpdate(config, { request, json });
	}
	const request = readTaskRequest({ command, task: argument, valueByFlag });
	if (request !== undefined) return runTaskChange(config, { request, json });
	if (command === "execution list") {
		const task = valueByFlag["--task"] ?? "";
		return runExecutionList(config, { task, json });
	}
	if (command === "execution get") {
		const task = valueByFlag["--task"] ?? "";
		const execution = executionIdSchema.parse(argument);
		return runExecutionGet(config, { task, execution, json });
	}
	process.stderr.write(usage);
	process.exitCode = 2;
};

process.on("uncaughtException", reportUnexpected);
process.stdout.on("error", ignoreClosedPipe);
process.stderr.on("error", ignoreClosedPipe);
run();
