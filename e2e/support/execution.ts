import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { runAtHome } from "./home.ts";
import { mustRunTask, readTaskFile } from "./task.ts";

type ExecutionFile = { id: string; name: string };

export const listExecution = (taskFolder: string) =>
	readdirSync(join(taskFolder, "execution")).sort();

export const locateExecution = (taskFolder: string, id: string) =>
	join(taskFolder, "execution", id);

export const readExecutionFile = (
	taskFolder: string,
	{ id, name }: ExecutionFile,
) => readTaskFile(locateExecution(taskFolder, id), name);

export const runExecution = (home: string, argumentList: string[]) =>
	runAtHome(home, ["--json", "execution", ...argumentList]);

export const mustRunExecution = (home: string, argumentList: string[]) => {
	const result = runExecution(home, argumentList);
	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stderr, "");
	return result.stdout;
};

export const blockTask = (home: string, task: string) => {
	const argumentList = ["block", task, "--note", "wait"];
	const id: string = JSON.parse(mustRunTask(home, argumentList)).state
		.execution_id;
	mustRunTask(home, ["unblock", task]);
	return id;
};
