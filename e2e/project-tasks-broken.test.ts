import assert from "node:assert/strict";
import { rmSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { mustBind, projectName } from "./support/bind.ts";
import { readLineList } from "./support/home.ts";
import { showProject, showProjectList } from "./support/project-store.ts";
import {
	changeFile,
	createTaskHome,
	createTaskList,
	locateTask,
	mustRunTask,
	writeDependent,
	writeNamedFile,
} from "./support/task.ts";

type Home = ReturnType<typeof createTaskHome>;

const invalid = "error.task.record.invalid";

const createChain = (home: Home) => {
	const result = createTaskList(home.path, [
		writeNamedFile(home.path, "base"),
		writeDependent(home.path, { name: "middle", dependencyList: ["base"] }),
		writeNamedFile(home.path, "last"),
	]);
	assert.equal(result.status, 0, result.stderr);
	return readLineList(result.stdout);
};

const summarize = (name: string, id: string) => ({
	id,
	name,
	status: "pending",
	dependencies: [],
});

const readTasks = (home: Home) => {
	const result = showProject(home.path, projectName);
	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stderr, "");
	return JSON.parse(result.stdout).tasks;
};

test("prints a task with a wrong property as an error next to the valid tasks", () => {
	using home = createTaskHome();
	const [base, middle, last] = createChain(home);
	const file = join(locateTask(home, last.id), "record.md");
	changeFile(file, { from: "limits_retry: 3", to: "limits_retry: -1" });
	const valid = [
		summarize("base", base.id),
		{ ...summarize("middle", middle.id), dependencies: ["base"] },
	];

	const tasks = readTasks(home);
	const listed = showProjectList(home.path);
	const bound = mustBind(home.path, [
		projectName,
		"llm",
		"luna",
		"scripted/happy-path:low",
	]);

	const [, , broken] = tasks;
	assert.deepEqual(tasks, [...valid, broken]);
	assert.deepEqual(Object.keys(broken), ["error"]);
	assert.deepEqual(Object.keys(broken.error), ["code", "message", "detail"]);
	assert.equal(broken.error.code, invalid);
	assert.deepEqual(broken.error.detail, { file, property: "limits_retry" });
	assert.equal(listed.status, 0, listed.stderr);
	assert.equal(listed.stderr, "");
	const [line] = readLineList(listed.stdout);
	assert.deepEqual(line.tasks, tasks);
	assert.deepEqual(bound.tasks, tasks);
});

test("edge: gives each broken task the error that task list prints", () => {
	using home = createTaskHome();
	const [base, , last] = createChain(home);
	rmSync(locateTask(home, base.id), { recursive: true });
	changeFile(join(locateTask(home, last.id), "state.json"), {
		from: "{",
		to: "",
	});

	const tasks = readTasks(home);

	const lineList = readLineList(mustRunTask(home.path, ["list"]));
	assert.equal(lineList.length, 2);
	assert.deepEqual(tasks, lineList);
});
