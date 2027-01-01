import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { mustBind, projectName } from "./support/bind.ts";
import { setMode } from "./support/file.ts";
import { readLineList, writeText } from "./support/home.ts";
import { showProject, showProjectList } from "./support/project-store.ts";
import {
	changeFile,
	createTaskHome,
	locateTask,
	mustCreateTask,
	mustRunTask,
} from "./support/task.ts";

type Home = ReturnType<typeof createTaskHome>;

const create = (home: Home, name: string) => {
	const task = mustCreateTask(home.path, { name, project: projectName });
	return { ...task, folder: locateTask(home, task.id) };
};

const summarize = ({ id, name }: ReturnType<typeof create>) => ({
	id,
	name,
	status: "pending",
	dependencies: [],
});

const readTasks = (home: string) => {
	const result = showProject(home, projectName);
	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stderr, "");
	return JSON.parse(result.stdout).tasks;
};

test("prints a task with a wrong property as an error next to the others", () => {
	using home = createTaskHome();
	const first = create(home, "first");
	const wrong = create(home, "wrong");
	const last = create(home, "last");
	const file = join(wrong.folder, "record.md");
	changeFile(file, { from: "limits_retry: 3", to: "limits_retry: -1" });

	const tasks = readTasks(home.path);
	const listed = showProjectList(home.path);

	const [, line] = readLineList(mustRunTask(home.path, ["list"]));
	assert.equal(line.error.code, "error.task.record.invalid");
	assert.deepEqual(line.error.detail, { file, property: "limits_retry" });
	assert.deepEqual(tasks, [summarize(first), line, summarize(last)]);
	assert.equal(listed.status, 0, listed.stderr);
	assert.deepEqual(JSON.parse(listed.stdout).tasks, tasks);
});

test("edge: prints the error of task list for each broken task", () => {
	using home = createTaskHome();
	const garbled = create(home, "garbled");
	const orphan = create(home, "orphan");
	writeText(join(garbled.folder, "state.json"), "{");
	changeFile(join(orphan.folder, "record.md"), {
		from: "dependencies: []",
		to: "dependencies: [gone]",
	});

	const tasks = readTasks(home.path);
	const bound = mustBind(home.path, [
		projectName,
		"llm",
		"luna",
		"scripted/happy-path:low",
	]);

	const lineList = readLineList(mustRunTask(home.path, ["list"]));
	assert.equal(lineList.length, 2);
	assert.deepEqual(tasks, lineList);
	assert.deepEqual(bound.tasks, lineList);
});

test("edge: prints the project when a task file has no permission", async () => {
	using home = createTaskHome();
	const locked = create(home, "locked");
	const valid = create(home, "valid");
	await setMode(join(locked.folder, "state.json"), 0);

	const [item, other] = readTasks(home.path);

	assert.equal(item.error.code, "error.store.connection.failed");
	assert.deepEqual(Object.keys(item.error), ["code", "message", "detail"]);
	assert.deepEqual(other, summarize(valid));
});
