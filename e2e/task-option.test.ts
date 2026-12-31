import assert from "node:assert/strict";
import { test } from "node:test";
import { readRefusal } from "./support/remote.ts";
import {
	createTask,
	createTaskHome,
	listTask,
	locateTask,
	readTaskFile,
	taskText,
	writeTaskFile,
} from "./support/task.ts";

const assertRefused = (option: string, valueList: string[]) => {
	using home = createTaskHome();
	const file = writeTaskFile(home.path, taskText);

	for (const value of valueList) {
		const result = createTask(home.path, file, {
			optionList: [option, value],
		});

		readRefusal(result, {
			code: "error.cli.option.invalid",
			detail: { option },
			status: 2,
		});
	}
	assert.deepEqual(listTask(home.path, home.id), []);
};

test("stores the worker of --worker", () => {
	using home = createTaskHome();
	const file = writeTaskFile(home.path, taskText);

	const result = createTask(home.path, file, {
		optionList: ["--worker", "homelab"],
	});

	assert.equal(result.status, 0, result.stderr);
	const task = JSON.parse(result.stdout);
	assert.equal(task.state.worker_id, "homelab");
	const state = readTaskFile(locateTask(home, task.id), "state.json");
	assert.equal(JSON.parse(state).worker_id, "homelab");
});

test("edge: refuses a worker that is not a key", () => {
	assertRefused("--worker", ["Home"]);
});

test("edge: refuses a time that has no offset or is no time", () => {
	assertRefused("--available-at", [
		"2026-12-31",
		"2026-12-31 08:00",
		"tomorrow",
	]);
});
