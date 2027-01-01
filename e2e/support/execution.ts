import assert from "node:assert/strict";
import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { runAtHome } from "./home.ts";
import { textListSchema, textSchema } from "./schema.ts";
import { mustRunTask, readTaskFile } from "./task.ts";

type ExecutionFile = { id: string; name: string };

const executionFileSchema = z.object({ id: textSchema, name: textSchema });

export const listExecution = async (taskFolder: string) => {
	const checkedTaskFolder = z.parse(textSchema, taskFolder);
	const entryList = await readdir(join(checkedTaskFolder, "execution"));
	return entryList.sort();
};

export const locateExecution = (taskFolder: string, id: string) => {
	const checkedTaskFolder = z.parse(textSchema, taskFolder);
	const checkedId = z.parse(textSchema, id);
	return join(checkedTaskFolder, "execution", checkedId);
};

export const readExecutionFile = (taskFolder: string, file: ExecutionFile) => {
	const checkedTaskFolder = z.parse(textSchema, taskFolder);
	const checkedFile = z.parse(executionFileSchema, file);
	const folder = locateExecution(checkedTaskFolder, checkedFile.id);
	return readTaskFile(folder, checkedFile.name);
};

export const runExecution = (home: string, argumentList: string[]) => {
	const checkedHome = z.parse(textSchema, home);
	const checkedArgumentList = z.parse(textListSchema, argumentList);
	return runAtHome(checkedHome, [
		"--json",
		"execution",
		...checkedArgumentList,
	]);
};

export const mustRunExecution = async (
	home: string,
	argumentList: string[],
) => {
	const checkedHome = z.parse(textSchema, home);
	const checkedArgumentList = z.parse(textListSchema, argumentList);
	const result = await runExecution(checkedHome, checkedArgumentList);
	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stderr, "");
	return result.stdout;
};

export const blockTask = async (home: string, task: string) => {
	const checkedHome = z.parse(textSchema, home);
	const checkedTask = z.parse(textSchema, task);
	const argumentList = ["block", checkedTask, "--note", "wait"];
	const output = await mustRunTask(checkedHome, argumentList);
	const id: string = JSON.parse(output).state.execution_id;
	await mustRunTask(checkedHome, ["unblock", checkedTask]);
	return id;
};
