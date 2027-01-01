import assert from "node:assert/strict";
import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { runAtHome } from "./home.ts";
import { mustRunTask, readTaskFile } from "./task.ts";

type ExecutionFile = { id: string; name: string };

export const listExecution = async (taskFolder: string) => {
	const entryList = await readdir(join(taskFolder, "execution"));
	return entryList.sort();
};

export const locateExecution = (taskFolder: string, id: string) =>
	join(taskFolder, "execution", id);

export const readExecutionFile = (
	taskFolder: string,
	{ id, name }: ExecutionFile,
) => readTaskFile(locateExecution(taskFolder, id), name);

export const runExecution = (home: string, argumentList: string[]) =>
	runAtHome(home, ["--json", "execution", ...argumentList]);

export const mustRunExecution = async (
	home: string,
	argumentList: string[],
) => {
	const result = await runExecution(home, argumentList);
	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stderr, "");
	return result.stdout;
};

export const blockTask = async (home: string, task: string) => {
	const argumentList = ["block", task, "--note", "wait"];
	const output = await mustRunTask(home, argumentList);
	const id: string = JSON.parse(output).state.execution_id;
	await mustRunTask(home, ["unblock", task]);
	return id;
};
