import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { projectName } from "./support/bind.ts";
import { readLineList } from "./support/home.ts";
import { readRefusal } from "./support/remote.ts";
import {
	changeFile,
	createTaskHome,
	locateTask,
	mustCreateGraph,
	mustRunTask,
	readStoreText,
	readTaskFile,
	runTask,
} from "./support/task.ts";

type Home = ReturnType<typeof createTaskHome>;

const chain = { a: [], b: ["a"], c: ["b"] };

const readStatus = (home: Home, id: string) =>
	JSON.parse(readTaskFile(locateTask(home, id), "state.json")).status;

const listName = (output: string): string[] =>
	readLineList(output).map(({ name }) => name);

test("discards a task with its dependents, from the last one", () => {
	using home = createTaskHome();
	const idByName = mustCreateGraph(home.path, chain);
	const argumentList = ["discard", `${projectName}/a`, "--force"];

	const output = mustRunTask(home.path, argumentList);

	assert.deepEqual(listName(output), ["c", "b", "a"]);
	for (const { id, state } of readLineList(output)) {
		assert.equal(state.status, "discarded");
		assert.equal(readStatus(home, id), "discarded");
	}
	assert.equal(idByName.size, 3);
});

test("edge: refuses without --force and names each unfinished dependent", () => {
	using home = createTaskHome();
	const idByName = mustCreateGraph(home.path, chain);
	const id = idByName.get("a") ?? "";
	const before = readStoreText(home.path);

	const result = runTask(home.path, ["discard", id]);

	readRefusal(result, {
		code: "error.task.record.in_use",
		detail: { task: id, dependents: ["b", "c"] },
		status: 1,
	});
	assert.deepEqual(readStoreText(home.path), before);
});

test("edge: needs no --force after each dependent was discarded", () => {
	using home = createTaskHome();
	const idByName = mustCreateGraph(home.path, chain);

	for (const name of ["c", "b", "a"]) {
		const id = idByName.get(name) ?? "";
		const output = mustRunTask(home.path, ["discard", id]);
		assert.deepEqual(listName(output), [name]);
		assert.equal(readStatus(home, id), "discarded");
	}
});

test("edge: discards a task that two dependents share before them", () => {
	using home = createTaskHome();
	const graph = { a: [], b: ["a"], c: ["a"], d: ["b", "c"] };
	const idByName = mustCreateGraph(home.path, graph);
	mustRunTask(home.path, ["pause", idByName.get("c") ?? ""]);

	const output = mustRunTask(home.path, [
		"discard",
		idByName.get("a") ?? "",
		"--force",
	]);

	const nameList = listName(output);
	assert.equal(nameList[0], "d");
	assert.equal(nameList.at(-1), "a");
	assert.deepEqual(nameList.toSorted(), ["a", "b", "c", "d"]);
});

test("edge: writes nothing when the status of one dependent refuses", () => {
	using home = createTaskHome();
	const idByName = mustCreateGraph(home.path, chain);
	const id = idByName.get("b") ?? "";
	changeFile(join(locateTask(home, id), "state.json"), {
		from: '"pending"',
		to: '"executing"',
	});
	const before = readStoreText(home.path);
	const argumentList = ["discard", idByName.get("a") ?? "", "--force"];

	const result = runTask(home.path, argumentList);

	readRefusal(result, {
		code: "error.task.status.not_allowed",
		detail: { task: id, command: "task discard", status: "executing" },
		status: 1,
	});
	assert.deepEqual(readStoreText(home.path), before);
});
