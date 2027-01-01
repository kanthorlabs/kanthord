import assert from "node:assert/strict";
import { join } from "node:path";
import { locatePi, runAtHome, startAtHome, writeConfig } from "./home.ts";
import { runProgram } from "./process/run.ts";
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

export const addRepository = async (home: string, name: string) => {
	const folder = locateRemote(home, name);
	const address = await createRemote(folder);
	await commitToRemote(folder);
	const result = await create(home, [address]);
	assert.equal(result.status, 0, result.stderr);
	return address;
};

export const addBranch = async (folder: string, branch: string) => {
	const argumentList = [
		"--git-dir",
		folder,
		"update-ref",
		`refs/heads/${branch}`,
		"refs/heads/main",
	];
	const result = await runProgram("git", argumentList);
	assert.equal(result.status, 0, result.stderr);
};

export const createBindable = async () => {
	const home = await createInstance();
	await writeConfig(join(locatePi(home.path), "models.json"), modelConfig);
	const address = await addRepository(home.path, "api");
	const file = await writeProjectFile(home.path, projectText);
	const result = await createProject(home.path, file);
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

export const mustBind = async (home: string, argumentList: string[]) => {
	const result = await bind(home, argumentList);
	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stderr, "");
	return JSON.parse(result.stdout);
};

export const startBind = (home: string, argumentList: string[]) =>
	startAtHome(home, ["--json", "project", "bind", ...argumentList]);

export const assertBindRefused = (
	result: Awaited<ReturnType<typeof bind>>,
	{ code, detail, status }: Refused,
) => {
	const context = `${result.stderr}${result.stdout}`;
	assert.equal(result.status, status, context);
	assert.equal(result.stdout, "", context);
	const failure = JSON.parse(result.stderr);
	assert.equal(failure.code, code, context);
	assert.deepEqual(failure.detail, detail, context);
};
