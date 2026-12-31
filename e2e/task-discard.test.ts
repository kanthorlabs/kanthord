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

type Home = ReturnType<typeof createTaskHome>;

const createOne = (home: Home, name: string) =>
	mustCreateTask(home.path, { name, project: projectName });

const readState = (home: Home, id: string) =>
	JSON.parse(readTaskFile(locateTask(home, id), "state.json"));

test("discards a pending task and prints it", () => {
	using home = createTaskHome();
	const { id } = createOne(home, "reset-table");
	const before = JSON.parse(mustRunTask(home.path, ["get", id]));
	const record = readTaskFile(locateTask(home, id), "record.md");
	const beforeDiscard = Date.now();

	const output = mustRunTask(home.path, ["discard", id]);

	const [discarded, ...otherList] = readLineList(output);
	assert.deepEqual(otherList, []);
	const { updated_at } = discarded.state;
	assert.ok(updated_at >= beforeDiscard && updated_at <= Date.now());
	assert.deepEqual(discarded, {
		...before,
		state: { ...before.state, status: "discarded", updated_at },
		waiting: [],
	});
	assert.deepEqual(readState(home, id), discarded.state);
	assert.equal(readTaskFile(locateTask(home, id), "record.md"), record);
});

test("edge: discards an available, a paused and a blocked task", () => {
	using home = createTaskHome();
	const paused = createOne(home, "paused-task");
	const blocked = createOne(home, "blocked-task");
	const available = createOne(home, "available-task");
	mustRunTask(home.path, ["pause", paused.id]);
	mustRunTask(home.path, ["block", blocked.id, "--note", "wait"]);
	mustChangeProject(home.path, "start");
	const caseList = [
		{ id: available.id, task: available.id, status: "available" },
		{ id: paused.id, task: `${projectName}/paused-task`, status: "paused" },
		{ id: blocked.id, task: blocked.id, status: "blocked" },
	];

	for (const { id, task, status } of caseList) {
		assert.equal(readState(home, id).status, status);
		const discarded = JSON.parse(mustRunTask(home.path, ["discard", task]));
		assert.equal(discarded.id, id);
		assert.equal(discarded.state.status, "discarded");
		assert.equal(readState(home, id).status, "discarded");
	}
});

test("edge: refuses to discard a task twice", () => {
	using home = createTaskHome();
	const { id } = createOne(home, "reset-table");
	mustRunTask(home.path, ["discard", id]);
	const before = readStoreText(home.path);

	for (const optionList of [[], ["--force"]]) {
		readRefusal(runTask(home.path, ["discard", id, ...optionList]), {
			code: "error.task.status.not_allowed",
			detail: { task: id, command: "task discard", status: "discarded" },
			status: 1,
		});
	}
	assert.deepEqual(readStoreText(home.path), before);
});
