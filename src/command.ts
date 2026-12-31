#!/usr/bin/env node
import manifest from "../package.json" with { type: "json" };
import { readCommandLine } from "./command-line.ts";
import { readConfig } from "./config/read.ts";
import { refuseConnection } from "./connection.ts";
import { exitCodeByErrorCode, type Failure } from "./error.ts";
import { bindModel, bindRepository } from "./project/bind.ts";
import { createProject } from "./project/create.ts";
import { getProject } from "./project/get.ts";
import { listProject } from "./project/list.ts";
import type { ProjectEntry } from "./project/record.ts";
import { createRepository } from "./repository/create.ts";
import { getRepository } from "./repository/get.ts";
import { listRepository } from "./repository/list.ts";
import type { RepositoryEntry } from "./repository/record.ts";
import { createTaskList } from "./task/create.ts";
import { getTask } from "./task/get.ts";
import { listTask } from "./task/list.ts";
import type { TaskEntry } from "./task/read.ts";
import { listSummary } from "./task/summary.ts";

const report = (failure: Failure, json: boolean) => {
	const line = json
		? JSON.stringify(failure)
		: `${failure.code}: ${failure.message}`;
	process.stderr.write(`${line}\n`);
	process.exitCode = exitCodeByErrorCode[failure.code];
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

const renderBroken = ({ code, message, detail }: Failure) =>
	`${code}: ${message} ${JSON.stringify(detail)}`;

const renderText = (entry: RepositoryEntry) => {
	if ("failure" in entry) return renderBroken(entry.failure);
	const { name, platform, address } = entry.record;
	return `${name}  ${platform}  ${address}`;
};

const renderProjectJson = (entry: ProjectEntry) =>
	JSON.stringify("failure" in entry ? { error: entry.failure } : entry.project);

const renderProjectText = (entry: ProjectEntry) => {
	if ("failure" in entry) return renderBroken(entry.failure);
	const { id, name, title, state } = entry.project;
	return `${name}  ${state.status}  ${id}  ${title}`;
};

const addTaskList = async (url: string, entry: ProjectEntry) => {
	if ("failure" in entry) return entry;
	const { id, state } = entry.project;
	const tasks = await listSummary(url, { id, status: state.status });
	return { project: { ...entry.project, tasks } };
};

type ProjectPrintParams = { entryList: ProjectEntry[]; json: boolean };

const printProjectList = async (
	url: string,
	{ entryList, json }: ProjectPrintParams,
) => {
	const printedList = await Promise.all(
		entryList.map((entry) => addTaskList(url, entry)),
	).catch(() => undefined);
	if (printedList === undefined) {
		return report(refuseConnection(url).failure, json);
	}
	const render = json ? renderProjectJson : renderProjectText;
	const lineList = printedList.map((entry) => `${render(entry)}\n`);
	process.stdout.write(lineList.join(""));
};

const renderTaskJson = (entry: TaskEntry) =>
	JSON.stringify("failure" in entry ? { error: entry.failure } : entry.task);

const renderTaskText = (entry: TaskEntry) => {
	if ("failure" in entry) return renderBroken(entry.failure);
	const { id, name, title, state } = entry.task;
	return `${name}  ${state.status}  ${id}  ${title}`;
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
	await printProjectList(read.config.store, { entryList: [created], json });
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
	await printProjectList(read.config.store, { entryList, json });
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
	await printProjectList(read.config.store, { entryList: [entry], json });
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
	await printProjectList(read.config.store, { entryList: [entry], json });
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
	if ("failureList" in created) {
		return created.failureList.forEach((failure) => {
			report(failure, json);
		});
	}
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
	if (command === "project bind") {
		return runProjectBind(config, {
			argumentList,
			valueByFlag,
			valueListByFlag,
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
	process.stderr.write(usage);
	process.exitCode = 2;
};

process.on("uncaughtException", reportUnexpected);
process.stdout.on("error", ignoreClosedPipe);
process.stderr.on("error", ignoreClosedPipe);
run();
