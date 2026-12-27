import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { join } from "node:path";
import { text } from "node:stream/consumers";
import { commandPath } from "./command.ts";
import { homeEnvironment, locatePi, runAtHome, writeConfig } from "./home.ts";
import {
	createProject,
	projectText,
	readProjectState,
	writeProjectFile,
} from "./project.ts";
import {
	commitToRemote,
	create,
	createInstance,
	createRemote,
} from "./remote.ts";

type Bindable = { path: string; id: string };

type Refused = {
	code: string;
	detail: Record<string, string>;
	status: number;
};

export const projectName = "account-recovery";

const scripted = {
	baseUrl: "http://127.0.0.1:9/v1",
	api: "openai-completions",
	models: [{ id: "happy-path" }],
};

const modelConfig = {
	providers: {
		scripted: { ...scripted, apiKey: "none" },
		keyless: scripted,
	},
};

export const locateRemote = (home: string, name: string) =>
	join(home, "remote", `${name}.git`);

export const addRepository = (home: string, name: string) => {
	const folder = locateRemote(home, name);
	const address = createRemote(folder);
	commitToRemote(folder);
	const result = create(home, [address]);
	assert.equal(result.status, 0, result.stderr);
	return address;
};

export const addBranch = (folder: string, branch: string) => {
	const argumentList = [
		"--git-dir",
		folder,
		"update-ref",
		`refs/heads/${branch}`,
		"refs/heads/main",
	];
	const result = spawnSync("git", argumentList, { encoding: "utf8" });
	assert.equal(result.status, 0, result.stderr);
};

export const createBindable = () => {
	const home = createInstance();
	writeConfig(join(locatePi(home.path), "models.json"), modelConfig);
	const address = addRepository(home.path, "api");
	const file = writeProjectFile(home.path, projectText);
	const result = createProject(home.path, file);
	assert.equal(result.status, 0, result.stderr);
	const id: string = JSON.parse(result.stdout).id;
	return Object.assign(home, { address, id });
};

export const readBoundState = ({ path, id }: Bindable) =>
	readProjectState(path, id);

export const bind = (home: string, argumentList: string[]) =>
	runAtHome(home, ["--json", "project", "bind", ...argumentList]);

export const bindApi = (home: string, optionList: string[]) =>
	bind(home, [projectName, "repository", "api", "local/api", ...optionList]);

export const mustBind = (home: string, argumentList: string[]) => {
	const result = bind(home, argumentList);
	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stderr, "");
	return JSON.parse(result.stdout);
};

export const startBind = async (home: string, argumentList: string[]) => {
	const child = spawn(
		commandPath,
		["--json", "project", "bind", ...argumentList],
		{ cwd: home, env: homeEnvironment(home) },
	);
	const [stderr, [status]] = await Promise.all([
		text(child.stderr),
		once(child, "close"),
		text(child.stdout),
	]);
	return { status, stderr };
};

export const assertBindRefused = (
	result: ReturnType<typeof bind>,
	{ code, detail, status }: Refused,
) => {
	const context = `${result.stderr}${result.stdout}`;
	assert.equal(result.status, status, context);
	assert.equal(result.stdout, "", context);
	const failure = JSON.parse(result.stderr);
	assert.equal(failure.code, code, context);
	assert.deepEqual(failure.detail, detail, context);
};
