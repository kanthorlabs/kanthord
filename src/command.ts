#!/usr/bin/env node
import manifest from "../package.json" with { type: "json" };
import { readCommandLine } from "./command-line.ts";
import { readConfig } from "./config/read.ts";
import { exitCodeByErrorCode, type Failure } from "./error.ts";
import { createProject } from "./project/create.ts";
import { createRepository } from "./repository/create.ts";
import { getRepository } from "./repository/get.ts";
import { listRepository } from "./repository/list.ts";
import type { RepositoryEntry } from "./repository/record.ts";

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

const renderText = (entry: RepositoryEntry) => {
	if ("failure" in entry) {
		const { code, message, detail } = entry.failure;
		return `${code}: ${message} ${JSON.stringify(detail)}`;
	}
	const { name, platform, address } = entry.record;
	return `${name}  ${platform}  ${address}`;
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
	const { id, name, title, state } = created.project;
	const line = json
		? JSON.stringify(created.project)
		: `${name}  ${state.status}  ${id}  ${title}`;
	process.stdout.write(`${line}\n`);
};

const run = async () => {
	const commandLine = readCommandLine();
	const { help, version, json, config, command, usage, failure } = commandLine;
	const { valueByFlag } = commandLine;
	const [argument = ""] = commandLine.argumentList;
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
	process.stderr.write(usage);
	process.exitCode = 2;
};

process.on("uncaughtException", reportUnexpected);
process.stdout.on("error", ignoreClosedPipe);
process.stderr.on("error", ignoreClosedPipe);
run();
