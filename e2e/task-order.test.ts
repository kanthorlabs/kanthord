import assert from "node:assert/strict";
import { test } from "node:test";
import { projectName } from "./support/bind.ts";
import { readLineList } from "./support/home.ts";
import {
	createTaskHome,
	createTaskList,
	listTask,
	mustRunTask,
	writeDependent,
	writeNamedFile,
} from "./support/task.ts";

const stopped = { reason: "project_stopped" };

const unfinished = (dependency: string) => ({
	reason: "dependency_unfinished",
	dependency,
	status: "pending",
});

const mustCreate = (home: string, fileList: string[]) => {
	const result = createTaskList(home, fileList);
	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stderr, "");
	return { output: result.stdout, taskList: readLineList(result.stdout) };
};

type Printed = { name: string };

const listName = (taskList: Printed[]) => taskList.map(({ name }) => name);

test("stores each dependency before the task that names it", () => {
	using home = createTaskHome();
	const fileList = [
		writeDependent(home.path, { name: "c", dependencyList: ["b"] }),
		writeDependent(home.path, { name: "b", dependencyList: ["a"] }),
		writeNamedFile(home.path, "a"),
	];

	const { output, taskList } = mustCreate(home.path, fileList);

	assert.deepEqual(listName(taskList), ["a", "b", "c"]);
	const idList = taskList.map(({ id }) => id);
	assert.deepEqual(idList, idList.toSorted());
	assert.deepEqual(listTask(home.path, home.id), idList);
	const listed = mustRunTask(home.path, ["list", "--project", projectName]);
	assert.equal(listed, output);
	assert.deepEqual(
		taskList.map(({ waiting }) => waiting),
		[[stopped], [stopped, unfinished("a")], [stopped, unfinished("b")]],
	);
	const later = writeDependent(home.path, {
		name: "d",
		dependencyList: ["c"],
	});
	const added = mustCreate(home.path, [later]);
	assert.deepEqual(listName(added.taskList), ["d"]);
	assert.deepEqual(added.taskList[0].waiting, [stopped, unfinished("c")]);
});

test("edge: stores the dependencies in the order of the property", () => {
	using home = createTaskHome();
	const fileList = [
		writeDependent(home.path, {
			name: "top",
			dependencyList: ["right", "left"],
		}),
		writeNamedFile(home.path, "other"),
		writeDependent(home.path, { name: "left", dependencyList: ["base"] }),
		writeDependent(home.path, { name: "right", dependencyList: ["base"] }),
		writeNamedFile(home.path, "base"),
	];

	const { taskList } = mustCreate(home.path, fileList);

	assert.deepEqual(listName(taskList), [
		"base",
		"right",
		"left",
		"top",
		"other",
	]);
	const idList = taskList.map(({ id }) => id);
	assert.deepEqual(listTask(home.path, home.id), idList);
	assert.deepEqual(taskList[3].waiting, [
		stopped,
		unfinished("right"),
		unfinished("left"),
	]);
});

test("edge: prints a stored file when the command reaches it", () => {
	using home = createTaskHome();
	const base = writeNamedFile(home.path, "a");
	const stored = mustCreate(home.path, [base]);
	const fileList = [
		writeDependent(home.path, { name: "c", dependencyList: ["b"] }),
		writeDependent(home.path, { name: "b", dependencyList: ["a"] }),
		base,
	];

	const first = mustCreate(home.path, fileList);
	const second = mustCreate(home.path, fileList);

	assert.deepEqual(listName(first.taskList), ["b", "c", "a"]);
	assert.ok(first.output.endsWith(stored.output), first.output);
	assert.deepEqual(listName(second.taskList), ["c", "b", "a"]);
	assert.equal(listTask(home.path, home.id).length, 3);
});
