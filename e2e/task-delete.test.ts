import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { projectName } from "./support/bind.ts";
import { blockTask, listExecution } from "./support/execution.ts";
import { readLineList } from "./support/home.ts";
import { readRefusal } from "./support/remote.ts";
import {
	changeFile,
	createTaskHome,
	listTask,
	locateTask,
	mustCreateGraph,
	mustCreateTask,
	mustRunTask,
	readStoreText,
	runTask,
	startTask,
} from "./support/task.ts";

const chain = { a: [], b: ["a"], c: ["b"] };

const listName = (output: string): string[] =>
	readLineList(output).map(({ name }) => name);

test("deletes a blocked task with its execution and prints it", () => {
	using home = createTaskHome();
	const { id } = mustCreateTask(home.path, {
		name: "reset-table",
		project: projectName,
	});
	blockTask(home.path, id);
	mustRunTask(home.path, ["block", id, "--note", "wait"]);
	const folder = locateTask(home, id);
	assert.equal(listExecution(folder).length, 2);
	const stored = mustRunTask(home.path, ["get", id]);

	const output = mustRunTask(home.path, ["delete", id]);

	assert.equal(output, stored);
	assert.equal(existsSync(folder), false);
	assert.deepEqual(listTask(home.path, home.id), []);
	readRefusal(runTask(home.path, ["get", id]), {
		code: "error.store.task.unknown",
		detail: { task: id },
		status: 1,
	});
});

test("edge: refuses to delete a task with a discarded dependent", () => {
	using home = createTaskHome();
	const idByName = mustCreateGraph(home.path, chain);
	const id = idByName.get("a") ?? "";
	mustRunTask(home.path, ["discard", idByName.get("c") ?? ""]);
	mustRunTask(home.path, ["discard", idByName.get("b") ?? ""]);
	const before = readStoreText(home.path);

	const result = runTask(home.path, ["delete", id]);

	readRefusal(result, {
		code: "error.task.record.in_use",
		detail: { task: id, dependents: ["b", "c"] },
		status: 1,
	});
	assert.deepEqual(readStoreText(home.path), before);
});

test("edge: deletes a task with its dependents, from the last one", () => {
	using home = createTaskHome();
	const idByName = mustCreateGraph(home.path, chain);
	mustRunTask(home.path, ["discard", idByName.get("c") ?? ""]);
	const argumentList = ["delete", `${projectName}/a`, "--force"];

	const output = mustRunTask(home.path, argumentList);

	assert.deepEqual(listName(output), ["c", "b", "a"]);
	assert.deepEqual(listTask(home.path, home.id), []);
});

test("edge: removes nothing when the status of one dependent refuses", () => {
	using home = createTaskHome();
	const idByName = mustCreateGraph(home.path, chain);
	const id = idByName.get("b") ?? "";
	changeFile(join(locateTask(home, id), "state.json"), {
		from: '"pending"',
		to: '"reviewing"',
	});
	const before = readStoreText(home.path);
	const argumentList = ["delete", idByName.get("a") ?? "", "--force"];

	const result = runTask(home.path, argumentList);

	readRefusal(result, {
		code: "error.task.status.not_allowed",
		detail: { task: id, command: "task delete", status: "reviewing" },
		status: 1,
	});
	assert.deepEqual(readStoreText(home.path), before);
});

test("edge: deletes a task for 10 commands at the same moment", async () => {
	using home = createTaskHome();
	const { id } = mustCreateTask(home.path, {
		name: "reset-table",
		project: projectName,
	});

	const resultList = await Promise.all(
		Array.from({ length: 10 }, () => startTask(home.path, ["delete", id])),
	);

	const refusedList = resultList.filter(({ status }) => status !== 0);
	assert.ok(refusedList.length < 10, JSON.stringify(resultList));
	for (const { status, stderr } of refusedList) {
		assert.equal(status, 1, stderr);
		assert.equal(JSON.parse(stderr).code, "error.store.task.unknown", stderr);
	}
	assert.deepEqual(listTask(home.path, home.id), []);
});
