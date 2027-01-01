import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { z } from "zod";
import { hasPath } from "./file.ts";
import {
	createHome,
	locateConfig,
	locateRecord,
	locateStore,
	runAtHome,
	writeConfig,
	writeText,
} from "./home.ts";
import { runProgram } from "./process/run.ts";
import { resultSchema, textListSchema, textSchema } from "./schema.ts";

type RefusalParams = {
	code: string;
	detail: Record<string, string | string[]>;
	status: number;
};

const refusalSchema = z.object({
	code: textSchema,
	detail: z.record(textSchema, z.union([textSchema, textListSchema])),
	status: z.int(),
});

const environment = {
	...Object.fromEntries(
		Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_")),
	),
	GIT_AUTHOR_NAME: "Test",
	GIT_AUTHOR_EMAIL: "test@example.com",
	GIT_COMMITTER_NAME: "Test",
	GIT_COMMITTER_EMAIL: "test@example.com",
};

const redirectedList = [
	"git@github.com:",
	"ssh://git@github.com/",
	"https://github.com/",
	"git@kanthorlabs.github.com:",
];

const runGit = async (folder: string, argumentList: string[]) => {
	const result = await runProgram("git", argumentList, {
		cwd: folder,
		environment,
		input: "",
	});
	assert.equal(result.status, 0, result.stderr);
	return result.stdout.trim();
};

export const createInstance = async () => {
	const home = await createHome();
	await writeConfig(locateConfig(home.path), { version: 1 });
	return home;
};

export const createRemote = async (folder: string) => {
	const checkedFolder = z.parse(textSchema, folder);
	const argumentList = ["init", "--quiet", "--bare", checkedFolder];
	const result = await runProgram("git", argumentList, { environment });
	assert.equal(result.status, 0, result.stderr);
	return pathToFileURL(checkedFolder).href;
};

export const commitToRemote = async (folder: string) => {
	const checkedFolder = z.parse(textSchema, folder);
	const tree = await runGit(checkedFolder, ["mktree"]);
	const commit = await runGit(checkedFolder, [
		"commit-tree",
		tree,
		"-m",
		"first",
	]);
	await runGit(checkedFolder, ["update-ref", "refs/heads/main", commit]);
};

export const redirectGithub = async (home: string, folder: string) => {
	const checkedHome = z.parse(textSchema, home);
	const checkedFolder = z.parse(textSchema, folder);
	const lineList = redirectedList.map((prefix) => `\tinsteadOf = ${prefix}`);
	const section = `[url "${pathToFileURL(checkedFolder).href}/"]`;
	const text = `${[section, ...lineList].join("\n")}\n`;
	await writeText(join(checkedHome, "home", ".gitconfig"), text);
};

export const create = (home: string, argumentList: string[]) => {
	const checkedHome = z.parse(textSchema, home);
	const checkedArgumentList = z.parse(textListSchema, argumentList);
	return runAtHome(checkedHome, [
		"--json",
		"repository",
		"create",
		...checkedArgumentList,
	]);
};

export const readRecord = (home: string, name: string) => {
	const checkedHome = z.parse(textSchema, home);
	const checkedName = z.parse(textSchema, name);
	const file = locateRecord(locateStore(checkedHome), checkedName);
	return readFile(file, "utf8");
};

export const hasStore = (home: string) => {
	const checkedHome = z.parse(textSchema, home);
	return hasPath(locateStore(checkedHome));
};

export const listFile = async (folder: string) => {
	const checkedFolder = z.parse(textSchema, folder);
	const entryList = await readdir(checkedFolder, {
		recursive: true,
		encoding: "utf8",
	});
	return entryList.sort();
};

export const readRefusal = (
	result: Awaited<ReturnType<typeof create>>,
	refusal: RefusalParams,
) => {
	const checkedResult = z.parse(resultSchema, result);
	const checkedRefusal = z.parse(refusalSchema, refusal);
	const { code, detail, status } = checkedRefusal;
	const context = `${checkedResult.stderr}${checkedResult.stdout}`;
	if (checkedResult.status !== status || checkedResult.stdout !== "") {
		throw new Error(`expected status ${status}: ${context}`);
	}
	const failure = JSON.parse(checkedResult.stderr);
	const isExpected =
		failure.code === code &&
		JSON.stringify(failure.detail) === JSON.stringify(detail);
	if (!isExpected) {
		throw new Error(`expected ${code} ${JSON.stringify(detail)}: ${context}`);
	}
	return context;
};
