import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import {
	createHome,
	locateConfig,
	locateRecord,
	locateStore,
	runAtHome,
	writeConfig,
	writeText,
} from "./home.ts";
import { childLimit } from "./limit.ts";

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

const runGit = (folder: string, argumentList: string[]) =>
	execFileSync("git", argumentList, {
		cwd: folder,
		env: environment,
		encoding: "utf8",
		input: "",
		timeout: childLimit,
	}).trim();

export const createInstance = () => {
	const home = createHome();
	writeConfig(locateConfig(home.path), { version: 1 });
	return home;
};

export const createRemote = (folder: string) => {
	execFileSync("git", ["init", "--quiet", "--bare", folder], {
		env: environment,
		timeout: childLimit,
	});
	return pathToFileURL(folder).href;
};

export const commitToRemote = (folder: string) => {
	const tree = runGit(folder, ["mktree"]);
	const commit = runGit(folder, ["commit-tree", tree, "-m", "first"]);
	runGit(folder, ["update-ref", "refs/heads/main", commit]);
};

export const redirectGithub = (home: string, folder: string) => {
	const lineList = redirectedList.map((prefix) => `\tinsteadOf = ${prefix}`);
	const section = `[url "${pathToFileURL(folder).href}/"]`;
	const text = `${[section, ...lineList].join("\n")}\n`;
	writeText(join(home, "home", ".gitconfig"), text);
};

export const create = (home: string, argumentList: string[]) =>
	runAtHome(home, ["--json", "repository", "create", ...argumentList]);

export const readRecord = (home: string, name: string) =>
	readFileSync(locateRecord(locateStore(home), name), "utf8");

export const hasStore = (home: string) => existsSync(locateStore(home));

export const listFile = (folder: string) =>
	readdirSync(folder, { recursive: true, encoding: "utf8" }).sort();

export const readRefusal = (
	result: ReturnType<typeof create>,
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
