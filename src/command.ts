#!/usr/bin/env node
import manifest from "../package.json" with { type: "json" };
import { readCommandLine } from "./command-line.ts";
import { exitCodeByErrorCode, type Failure } from "./error.ts";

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

const run = () => {
	const { help, version, json, usage, failure } = readCommandLine();
	if (failure !== undefined) return report(failure, json);
	if (help) return process.stdout.write(usage);
	if (version) return process.stdout.write(`${manifest.version}\n`);
	process.stderr.write(usage);
	process.exitCode = 2;
};

process.on("uncaughtException", reportUnexpected);
process.stdout.on("error", ignoreClosedPipe);
process.stderr.on("error", ignoreClosedPipe);
run();
