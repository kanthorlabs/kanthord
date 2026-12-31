import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { writeText } from "./support/home.ts";
import { locateProject, readProjectState } from "./support/project.ts";
import {
	createTask,
	createTaskHome,
	locateTask,
	readTaskFile,
	taskText,
	writeTaskFile,
} from "./support/task.ts";

type Home = ReturnType<typeof createTaskHome>;

const yearTime = 365 * 24 * 60 * 60 * 1000;

const stopped = { reason: "project_stopped" };

const writeAhead = () => {
	const time = Date.now() + yearTime;
	return { time, text: new Date(time).toISOString() };
};

const create = (home: Home, optionList: string[]) => {
	const file = writeTaskFile(home.path, taskText);
	const result = createTask(home.path, file, { optionList });
	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stderr, "");
	return JSON.parse(result.stdout);
};

const readState = (home: Home, taskId: string) =>
	JSON.parse(readTaskFile(locateTask(home, taskId), "state.json"));

const startProject = (home: Home) => {
	const folder = locateProject(home.path, home.id);
	const state = JSON.parse(readProjectState(home.path, home.id));
	writeText(
		join(folder, "state.json"),
		JSON.stringify({ ...state, status: "started" }),
	);
};

test("says that a task waits for its project and for its time", () => {
	using home = createTaskHome();
	const { time, text } = writeAhead();

	const task = create(home, ["--available-at", text]);

	assert.equal(task.state.available_at, time);
	assert.equal(readState(home, task.id).available_at, time);
	assert.deepEqual(task.waiting, [
		stopped,
		{ reason: "available_at_ahead", available_at: time },
	]);
});

test("edge: says only that the project is stopped without the option", () => {
	using home = createTaskHome();
	const before = Date.now();

	const task = create(home, []);

	const { available_at } = task.state;
	assert.ok(available_at >= before && available_at <= Date.now());
	assert.deepEqual(task.waiting, [stopped]);
});

test("edge: says only that the time is ahead for a started project", () => {
	using home = createTaskHome();
	startProject(home);
	const { time, text } = writeAhead();

	const task = create(home, ["--available-at", text]);

	assert.deepEqual(task.waiting, [
		{ reason: "available_at_ahead", available_at: time },
	]);
});

test("edge: reads a time with another offset and one that has passed", () => {
	using home = createTaskHome();

	const task = create(home, ["--available-at=2020-12-31T15:00:00+07:00"]);

	assert.equal(task.state.available_at, Date.UTC(2020, 11, 31, 8));
	assert.deepEqual(task.waiting, [stopped]);
});
