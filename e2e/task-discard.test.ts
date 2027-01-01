import assert from "node:assert/strict";
import { test } from "node:test";
import { projectName } from "./support/bind.ts";
import { readLineList } from "./support/home.ts";
import { mustChangeProject } from "./support/project-change.ts";
import { readRefusal } from "./support/remote.ts";
import {
	createTaskHome,
	locateTask,
	mustCreateTask,
	mustRunTask,
	readStoreText,
	readTaskFile,
	runTask,
} from "./support/task.ts";

type Home = Awaited<ReturnType<typeof createTaskHome>>;

const createOne = (home: Home, name: string) =>
	mustCreateTask(home.path, { name, project: projectName });

const readState = async (home: Home, id: string) =>
	JSON.parse(await readTaskFile(locateTask(home, id), "state.json"));

test("discards a pending task and prints it", async () => {
	await using home = await createTaskHome();
	const { id } = await createOne(home, "reset-table");
	const before = JSON.parse(await mustRunTask(home.path, ["get", id]));
	const record = await readTaskFile(locateTask(home, id), "record.md");
	const beforeDiscard = Date.now();

	const output = await mustRunTask(home.path, ["discard", id]);

	const [discarded, ...otherList] = readLineList(output);
	assert.deepEqual(otherList, []);
	const { updated_at } = discarded.state;
	assert.ok(updated_at >= beforeDiscard && updated_at <= Date.now());
	assert.deepEqual(discarded, {
		...before,
		state: { ...before.state, status: "discarded", updated_at },
		waiting: [],
	});
	assert.deepEqual(await readState(home, id), discarded.state);
	assert.equal(await readTaskFile(locateTask(home, id), "record.md"), record);
});

test("edge: discards an available, a paused and a blocked task", async () => {
	await using home = await createTaskHome();
	const paused = await createOne(home, "paused-task");
	const blocked = await createOne(home, "blocked-task");
	const available = await createOne(home, "available-task");
	await mustRunTask(home.path, ["pause", paused.id]);
	await mustRunTask(home.path, ["block", blocked.id, "--note", "wait"]);
	await mustChangeProject(home.path, "start");
	const caseList = [
		{ id: available.id, task: available.id, status: "available" },
		{ id: paused.id, task: `${projectName}/paused-task`, status: "paused" },
		{ id: blocked.id, task: blocked.id, status: "blocked" },
	];

	for (const { id, task, status } of caseList) {
		assert.equal((await readState(home, id)).status, status);
		const discarded = JSON.parse(
			await mustRunTask(home.path, ["discard", task]),
		);
		assert.equal(discarded.id, id);
		assert.equal(discarded.state.status, "discarded");
		assert.equal((await readState(home, id)).status, "discarded");
	}
});

test("edge: refuses to discard a task twice", async () => {
	await using home = await createTaskHome();
	const { id } = await createOne(home, "reset-table");
	await mustRunTask(home.path, ["discard", id]);
	const before = await readStoreText(home.path);

	for (const optionList of [[], ["--force"]]) {
		readRefusal(await runTask(home.path, ["discard", id, ...optionList]), {
			code: "error.task.status.not_allowed",
			detail: { task: id, command: "task discard", status: "discarded" },
			status: 1,
		});
	}
	assert.deepEqual(await readStoreText(home.path), before);
});
