import { spawnSync } from "node:child_process";
import {
	mkdirSync,
	mkdtempDisposableSync,
	readFileSync,
	realpathSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { commandPath } from "./command.ts";
import { childLimit } from "./limit.ts";
import { runProgram } from "./process/run.ts";

type RunParams = { environment?: Record<string, string | undefined> };

export const repositoryRecord = readFileSync(
	join(import.meta.dirname, "repository-record.md"),
	"utf8",
);

export const createHome = () =>
	mkdtempDisposableSync(join(realpathSync(tmpdir()), "kanthord-home-"));

export const locateConfig = (folder: string) =>
	join(folder, "config", "kanthord", "config.json");

export const locateStore = (folder: string) => join(folder, "data", "kanthord");

export const locatePi = (folder: string) => join(folder, "pi");

export const locateRecord = (store: string, name: string) =>
	join(store, "repository", name, "record.md");

export const writeText = (path: string, text: string) => {
	mkdirSync(dirname(path), { recursive: true });
	writeFileSync(path, text);
};

export const writeConfig = (path: string, config: unknown) =>
	writeText(path, JSON.stringify(config));

export const homeEnvironment = (folder: string) => ({
	HOME: join(folder, "home"),
	XDG_CONFIG_HOME: join(folder, "config"),
	XDG_DATA_HOME: join(folder, "data"),
	PI_CODING_AGENT_DIR: locatePi(folder),
	PATH: process.env.PATH,
});

export const runAtHome = (
	folder: string,
	argumentList: string[],
	params: RunParams = {},
) =>
	spawnSync(commandPath, argumentList, {
		cwd: folder,
		encoding: "utf8",
		env: { ...homeEnvironment(folder), ...params.environment },
		timeout: childLimit,
	});

export const startAtHome = (folder: string, argumentList: string[]) =>
	runProgram(commandPath, argumentList, {
		cwd: folder,
		environment: homeEnvironment(folder),
	});

export const readLineList = (output: string) =>
	output
		.split("\n")
		.filter((line) => line !== "")
		.map((line) => JSON.parse(line));
