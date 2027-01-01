import assert from "node:assert/strict";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { z } from "zod";
import { locatePi, runAtHome, startAtHome, writeConfig } from "./home.ts";
import { copyHome } from "./home-copy.ts";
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
import {
	placeSchema,
	resultSchema,
	textByNameSchema,
	textListSchema,
	textSchema,
} from "./schema.ts";

type Bindable = { path: string; id: string };

type Refused = {
	code: string;
	detail: Record<string, string>;
	status: number;
};

export const projectName = "account-recovery";

const refusedSchema = z.object({
	code: textSchema,
	detail: textByNameSchema,
	status: z.int(),
});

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

export const locateRemote = (home: string, name: string) => {
	const checkedHome = z.parse(textSchema, home);
	const checkedName = z.parse(textSchema, name);
	return join(checkedHome, "remote", `${checkedName}.git`);
};

export const addRepository = async (home: string, name: string) => {
	const checkedHome = z.parse(textSchema, home);
	const checkedName = z.parse(textSchema, name);
	const folder = locateRemote(checkedHome, checkedName);
	const address = await createRemote(folder);
	await commitToRemote(folder);
	const result = await create(checkedHome, [address]);
	assert.equal(result.status, 0, result.stderr);
	return address;
};

export const addBranch = async (folder: string, branch: string) => {
	const checkedFolder = z.parse(textSchema, folder);
	const checkedBranch = z.parse(textSchema, branch);
	const argumentList = [
		"--git-dir",
		checkedFolder,
		"update-ref",
		`refs/heads/${checkedBranch}`,
		"refs/heads/main",
	];
	const result = await runProgram("git", argumentList);
	assert.equal(result.status, 0, result.stderr);
};

const buildBindable = async () => {
	const home = await createInstance();
	process.once("beforeExit", () => home.remove());
	await writeConfig(join(locatePi(home.path), "models.json"), modelConfig);
	const address = await addRepository(home.path, "api");
	const file = await writeProjectFile(home.path, projectText);
	const result = await createProject(home.path, file);
	assert.equal(result.status, 0, result.stderr);
	const id: string = JSON.parse(result.stdout).id;
	return Object.assign(home, { address, id });
};

let preparedBindable: ReturnType<typeof buildBindable> | undefined;

export const copyBindable = async (prepared: Bindable) => {
	const checkedPrepared = z.parse(placeSchema, prepared);
	const home = await copyHome(checkedPrepared.path);
	const address = pathToFileURL(locateRemote(home.path, "api")).href;
	return Object.assign(home, { address, id: checkedPrepared.id });
};

export const createBindable = async () => {
	preparedBindable ??= buildBindable();
	return copyBindable(await preparedBindable);
};

export const readBoundState = (bindable: Bindable) => {
	const checkedBindable = z.parse(placeSchema, bindable);
	return readProjectState(checkedBindable.path, checkedBindable.id);
};

export const bind = (home: string, argumentList: string[]) => {
	const checkedHome = z.parse(textSchema, home);
	const checkedArgumentList = z.parse(textListSchema, argumentList);
	return runAtHome(checkedHome, [
		"--json",
		"project",
		"bind",
		...checkedArgumentList,
	]);
};

export const bindApi = (home: string, optionList: string[]) => {
	const checkedHome = z.parse(textSchema, home);
	const checkedOptionList = z.parse(textListSchema, optionList);
	return bind(checkedHome, [
		projectName,
		"repository",
		"api",
		"local/api",
		...checkedOptionList,
	]);
};

export const mustBind = async (home: string, argumentList: string[]) => {
	const checkedHome = z.parse(textSchema, home);
	const checkedArgumentList = z.parse(textListSchema, argumentList);
	const result = await bind(checkedHome, checkedArgumentList);
	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stderr, "");
	return JSON.parse(result.stdout);
};

export const startBind = (home: string, argumentList: string[]) => {
	const checkedHome = z.parse(textSchema, home);
	const checkedArgumentList = z.parse(textListSchema, argumentList);
	return startAtHome(checkedHome, [
		"--json",
		"project",
		"bind",
		...checkedArgumentList,
	]);
};

export const assertBindRefused = (
	result: Awaited<ReturnType<typeof bind>>,
	refused: Refused,
) => {
	const checkedResult = z.parse(resultSchema, result);
	const checkedRefused = z.parse(refusedSchema, refused);
	const { code, detail, status } = checkedRefused;
	const context = `${checkedResult.stderr}${checkedResult.stdout}`;
	assert.equal(checkedResult.status, status, context);
	assert.equal(checkedResult.stdout, "", context);
	const failure = JSON.parse(checkedResult.stderr);
	assert.equal(failure.code, code, context);
	assert.deepEqual(failure.detail, detail, context);
};
