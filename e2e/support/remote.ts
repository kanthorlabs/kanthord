import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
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

type RefusalParams = {
	code: string;
	detail: Record<string, string | string[]>;
	status: number;
};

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
	const argumentList = ["init", "--quiet", "--bare", folder];
	const result = await runProgram("git", argumentList, { environment });
	assert.equal(result.status, 0, result.stderr);
	return pathToFileURL(folder).href;
};

export const commitToRemote = async (folder: string) => {
	const tree = await runGit(folder, ["mktree"]);
	const commit = await runGit(folder, ["commit-tree", tree, "-m", "first"]);
	await runGit(folder, ["update-ref", "refs/heads/main", commit]);
};

export const redirectGithub = async (home: string, folder: string) => {
	const lineList = redirectedList.map((prefix) => `\tinsteadOf = ${prefix}`);
	const section = `[url "${pathToFileURL(folder).href}/"]`;
	const text = `${[section, ...lineList].join("\n")}\n`;
	await writeText(join(home, "home", ".gitconfig"), text);
};

export const create = (home: string, argumentList: string[]) =>
	runAtHome(home, ["--json", "repository", "create", ...argumentList]);

export const readRecord = (home: string, name: string) =>
	readFile(locateRecord(locateStore(home), name), "utf8");

export const hasStore = (home: string) => hasPath(locateStore(home));

export const listFile = async (folder: string) => {
	const entryList = await readdir(folder, {
		recursive: true,
		encoding: "utf8",
	});
	return entryList.sort();
};

export const readRefusal = (
	result: Awaited<ReturnType<typeof create>>,
	{ code, detail, status }: RefusalParams,
) => {
	const context = `${result.stderr}${result.stdout}`;
	if (result.status !== status || result.stdout !== "") {
		throw new Error(`expected status ${status}: ${context}`);
	}
	const failure = JSON.parse(result.stderr);
	const isExpected =
		failure.code === code &&
		JSON.stringify(failure.detail) === JSON.stringify(detail);
	if (!isExpected) {
		throw new Error(`expected ${code} ${JSON.stringify(detail)}: ${context}`);
	}
	return context;
};
