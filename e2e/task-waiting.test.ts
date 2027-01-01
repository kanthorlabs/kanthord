import assert from "node:assert/strict";
import { test } from "node:test";
import { mustChangeProject } from "./support/project-change.ts";
import {
	createTask,
	createTaskHome,
	locateTask,
	readTaskFile,
	taskText,
	writeTaskFile,
} from "./support/task.ts";

type Home = Awaited<ReturnType<typeof createTaskHome>>;

const yearTime = 365 * 24 * 60 * 60 * 1000;

const stopped = { reason: "project_stopped" };

const writeAhead = () => {
	const time = Date.now() + yearTime;
	return { time, text: new Date(time).toISOString() };
};

const create = async (home: Home, optionList: string[]) => {
	const file = await writeTaskFile(home.path, taskText);
	const result = await createTask(home.path, file, { optionList });
	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stderr, "");
	return JSON.parse(result.stdout);
};

const readState = async (home: Home, taskId: string) =>
	JSON.parse(await readTaskFile(locateTask(home, taskId), "state.json"));

test("says that a task waits for its project and for its time", async () => {
	await using home = await createTaskHome();
	const { time, text } = writeAhead();

	const task = await create(home, ["--available-at", text]);

	assert.equal(task.state.available_at, time);
	assert.equal((await readState(home, task.id)).available_at, time);
	assert.deepEqual(task.waiting, [
		stopped,
		{ reason: "available_at_ahead", available_at: time },
	]);
});

test("edge: says only that the project is stopped without the option", async () => {
	await using home = await createTaskHome();
	const before = Date.now();

	const task = await create(home, []);

	const { available_at } = task.state;
	assert.ok(available_at >= before && available_at <= Date.now());
	assert.deepEqual(task.waiting, [stopped]);
});

test("edge: says only that the time is ahead for a started project", async () => {
	await using home = await createTaskHome();
	await mustChangeProject(home.path, "start");
	const { time, text } = writeAhead();

	const task = await create(home, ["--available-at", text]);

	assert.deepEqual(task.waiting, [
		{ reason: "available_at_ahead", available_at: time },
	]);
});

test("edge: reads a time with another offset and one that has passed", async () => {
	await using home = await createTaskHome();

	const task = await create(home, ["--available-at=2020-12-31T15:00:00+07:00"]);

	assert.equal(task.state.available_at, Date.UTC(2020, 11, 31, 8));
	assert.deepEqual(task.waiting, [stopped]);
});
