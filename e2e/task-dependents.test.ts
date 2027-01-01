import assert from "node:assert/strict";
import { test } from "node:test";
import { projectName } from "./support/bind.ts";
import { readLineList } from "./support/home.ts";
import { readRefusal } from "./support/remote.ts";
import {
	createTaskHome,
	locateTask,
	mustCreateGraph,
	mustRunTask,
	readStoreText,
	readTaskFile,
	runTask,
} from "./support/task.ts";

type Home = Awaited<ReturnType<typeof createTaskHome>>;

const chain = { a: [], b: ["a"], c: ["b"] };

const readStatus = async (home: Home, id: string) =>
	JSON.parse(await readTaskFile(locateTask(home, id), "state.json")).status;

const listName = (output: string): string[] =>
	readLineList(output).map(({ name }) => name);

test("discards a task with its dependents, from the last one", async () => {
	await using home = await createTaskHome();
	const idByName = await mustCreateGraph(home.path, chain);
	const argumentList = ["discard", `${projectName}/a`, "--force"];

	const output = await mustRunTask(home.path, argumentList);

	assert.deepEqual(listName(output), ["c", "b", "a"]);
	for (const { id, state } of readLineList(output)) {
		assert.equal(state.status, "discarded");
		assert.equal(await readStatus(home, id), "discarded");
	}
	assert.equal(idByName.size, 3);
});

test("edge: refuses without --force and names each unfinished dependent", async () => {
	await using home = await createTaskHome();
	const idByName = await mustCreateGraph(home.path, chain);
	const id = idByName.get("a") ?? "";
	const before = await readStoreText(home.path);

	const result = await runTask(home.path, ["discard", id]);

	readRefusal(result, {
		code: "error.task.record.in_use",
		detail: { task: id, dependents: ["b", "c"] },
		status: 1,
	});
	assert.deepEqual(await readStoreText(home.path), before);
});

test("edge: needs no --force after each dependent was discarded", async () => {
	await using home = await createTaskHome();
	const idByName = await mustCreateGraph(home.path, chain);

	for (const name of ["c", "b", "a"]) {
		const id = idByName.get(name) ?? "";
		const output = await mustRunTask(home.path, ["discard", id]);
		assert.deepEqual(listName(output), [name]);
		assert.equal(await readStatus(home, id), "discarded");
	}
});

test("edge: discards a task that two dependents share before them", async () => {
	await using home = await createTaskHome();
	const graph = { a: [], b: ["a"], c: ["a"], d: ["b", "c"] };
	const idByName = await mustCreateGraph(home.path, graph);
	await mustRunTask(home.path, ["pause", idByName.get("c") ?? ""]);

	const output = await mustRunTask(home.path, [
		"discard",
		idByName.get("a") ?? "",
		"--force",
	]);

	const nameList = listName(output);
	assert.equal(nameList[0], "d");
	assert.equal(nameList.at(-1), "a");
	assert.deepEqual(nameList.toSorted(), ["a", "b", "c", "d"]);
});
