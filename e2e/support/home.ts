import {
	mkdir,
	mkdtempDisposable,
	readFile,
	realpath,
	writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { commandPath } from "./command.ts";
import { runProgram } from "./process/run.ts";

type RunParams = { environment?: Record<string, string | undefined> };

export const repositoryRecord = await readFile(
	join(import.meta.dirname, "repository-record.md"),
	"utf8",
);

export const createHome = async () =>
	mkdtempDisposable(join(await realpath(tmpdir()), "kanthord-home-"));

export const locateConfig = (folder: string) =>
	join(folder, "config", "kanthord", "config.json");

export const locateStore = (folder: string) => join(folder, "data", "kanthord");

export const locatePi = (folder: string) => join(folder, "pi");

export const locateRecord = (store: string, name: string) =>
	join(store, "repository", name, "record.md");

export const writeText = async (path: string, text: string) => {
	await mkdir(dirname(path), { recursive: true });
	await writeFile(path, text);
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
	runProgram(commandPath, argumentList, {
		cwd: folder,
		environment: { ...homeEnvironment(folder), ...params.environment },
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
