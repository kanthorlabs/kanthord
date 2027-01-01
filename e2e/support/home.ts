import {
	mkdir,
	mkdtempDisposable,
	readFile,
	realpath,
	writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { z } from "zod";
import { commandPath } from "./command.ts";
import { runProgram } from "./process/run.ts";
import { textListSchema, textSchema } from "./schema.ts";

type RunParams = { environment?: Record<string, string | undefined> };

const runParamsSchema = z.strictObject({
	environment: z.record(textSchema, textSchema.optional()).optional(),
});

const configSchema = z.record(textSchema, z.json());

export const repositoryRecord = await readFile(
	join(import.meta.dirname, "repository-record.md"),
	"utf8",
);

export const compileCache = resolve(tmpdir(), "kanthord-compile-cache");

export const createHome = async () =>
	mkdtempDisposable(join(await realpath(tmpdir()), "kanthord-home-"));

export const locateConfig = (folder: string) => {
	const checkedFolder = z.parse(textSchema, folder);
	return join(checkedFolder, "config", "kanthord", "config.json");
};

export const locateStore = (folder: string) => {
	const checkedFolder = z.parse(textSchema, folder);
	return join(checkedFolder, "data", "kanthord");
};

export const locatePi = (folder: string) => {
	const checkedFolder = z.parse(textSchema, folder);
	return join(checkedFolder, "pi");
};

export const locateRecord = (store: string, name: string) => {
	const checkedStore = z.parse(textSchema, store);
	const checkedName = z.parse(textSchema, name);
	return join(checkedStore, "repository", checkedName, "record.md");
};

export const writeText = async (path: string, text: string) => {
	const checkedPath = z.parse(textSchema, path);
	const checkedText = z.parse(textSchema, text);
	await mkdir(dirname(checkedPath), { recursive: true });
	await writeFile(checkedPath, checkedText);
};

export const writeConfig = (path: string, config: unknown) => {
	const checkedPath = z.parse(textSchema, path);
	const checkedConfig = z.parse(configSchema, config);
	return writeText(checkedPath, JSON.stringify(checkedConfig));
};

export const homeEnvironment = (folder: string) => {
	const checkedFolder = z.parse(textSchema, folder);
	return {
		HOME: join(checkedFolder, "home"),
		XDG_CONFIG_HOME: join(checkedFolder, "config"),
		XDG_DATA_HOME: join(checkedFolder, "data"),
		PI_CODING_AGENT_DIR: locatePi(checkedFolder),
		PATH: process.env.PATH,
	};
};

const commandEnvironment = (folder: string) => ({
	...homeEnvironment(folder),
	NODE_COMPILE_CACHE: compileCache,
});

export const runAtHome = (
	folder: string,
	argumentList: string[],
	params: RunParams = {},
) => {
	const checkedFolder = z.parse(textSchema, folder);
	const checkedArgumentList = z.parse(textListSchema, argumentList);
	const checkedParams = z.parse(runParamsSchema, params);
	return runProgram(commandPath, checkedArgumentList, {
		cwd: checkedFolder,
		environment: {
			...commandEnvironment(checkedFolder),
			...checkedParams.environment,
		},
	});
};

export const startAtHome = (folder: string, argumentList: string[]) => {
	const checkedFolder = z.parse(textSchema, folder);
	const checkedArgumentList = z.parse(textListSchema, argumentList);
	return runProgram(commandPath, checkedArgumentList, {
		cwd: checkedFolder,
		environment: commandEnvironment(checkedFolder),
	});
};

export const readLineList = (output: string) => {
	const checkedOutput = z.parse(textSchema, output);
	return checkedOutput
		.split("\n")
		.filter((line) => line !== "")
		.map((line) => JSON.parse(line));
};
