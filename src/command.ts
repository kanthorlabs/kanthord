#!/usr/bin/env node
import manifest from "../package.json" with { type: "json" };
import { readCommandLine } from "./command-line.ts";
import { readConfig } from "./config/read.ts";
import { exitCodeByErrorCode, type Failure } from "./error.ts";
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

const run = async () => {
	const { help, version, json, config, command, usage, failure } =
		readCommandLine();
	if (failure !== undefined) return report(failure, json);
	if (help) return process.stdout.write(usage);
	if (version) return process.stdout.write(`${manifest.version}\n`);
	if (command === "repository list") return runRepositoryList(config, json);
	process.stderr.write(usage);
	process.exitCode = 2;
};

process.on("uncaughtException", reportUnexpected);
process.stdout.on("error", ignoreClosedPipe);
process.stderr.on("error", ignoreClosedPipe);
run();
