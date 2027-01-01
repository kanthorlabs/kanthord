import assert from "node:assert/strict";
import { test } from "node:test";
import { projectName } from "./support/bind.ts";
import { blockTask, listExecution } from "./support/execution.ts";
import { hasPath } from "./support/file.ts";
import { readLineList } from "./support/home.ts";
import { readRefusal } from "./support/remote.ts";
import {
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

test("deletes a blocked task with its execution and prints it", async () => {
	await using home = await createTaskHome();
	const { id } = await mustCreateTask(home.path, {
		name: "reset-table",
		project: projectName,
	});
	await blockTask(home.path, id);
	await mustRunTask(home.path, ["block", id, "--note", "wait"]);
	const folder = locateTask(home, id);
	assert.equal((await listExecution(folder)).length, 2);
	const stored = await mustRunTask(home.path, ["get", id]);

	const output = await mustRunTask(home.path, ["delete", id]);

	assert.equal(output, stored);
	assert.equal(await hasPath(folder), false);
	assert.deepEqual(await listTask(home.path, home.id), []);
	readRefusal(await runTask(home.path, ["get", id]), {
		code: "error.store.task.unknown",
		detail: { task: id },
		status: 1,
	});
});

test("edge: refuses to delete a task with a discarded dependent", async () => {
	await using home = await createTaskHome();
	const idByName = await mustCreateGraph(home.path, chain);
	const id = idByName.get("a") ?? "";
	await mustRunTask(home.path, ["discard", idByName.get("c") ?? ""]);
	await mustRunTask(home.path, ["discard", idByName.get("b") ?? ""]);
	const before = await readStoreText(home.path);

	const result = await runTask(home.path, ["delete", id]);

	readRefusal(result, {
		code: "error.task.record.in_use",
		detail: { task: id, dependents: ["b", "c"] },
		status: 1,
	});
	assert.deepEqual(await readStoreText(home.path), before);
});

test("edge: deletes a task with its dependents, from the last one", async () => {
	await using home = await createTaskHome();
	const idByName = await mustCreateGraph(home.path, chain);
	await mustRunTask(home.path, ["discard", idByName.get("c") ?? ""]);
	const argumentList = ["delete", `${projectName}/a`, "--force"];

	const output = await mustRunTask(home.path, argumentList);

	assert.deepEqual(listName(output), ["c", "b", "a"]);
	assert.deepEqual(await listTask(home.path, home.id), []);
});

test("edge: deletes a task for 10 commands at the same moment", async () => {
	await using home = await createTaskHome();
	const { id } = await mustCreateTask(home.path, {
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
	assert.deepEqual(await listTask(home.path, home.id), []);
});
