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

const assertRefused = async (option: string, valueList: string[]) => {
	await using home = await createTaskHome();
	const file = await writeTaskFile(home.path, taskText);

	for (const value of valueList) {
		const result = await createTask(home.path, file, {
			optionList: [option, value],
		});

		readRefusal(result, {
			code: "error.cli.option.invalid",
			detail: { option },
			status: 2,
		});
	}
	assert.deepEqual(await listTask(home.path, home.id), []);
};

test("stores the worker of --worker", async () => {
	await using home = await createTaskHome();
	const file = await writeTaskFile(home.path, taskText);

	const result = await createTask(home.path, file, {
		optionList: ["--worker", "homelab"],
	});

	assert.equal(result.status, 0, result.stderr);
	const task = JSON.parse(result.stdout);
	assert.equal(task.state.worker_id, "homelab");
	const state = await readTaskFile(locateTask(home, task.id), "state.json");
	assert.equal(JSON.parse(state).worker_id, "homelab");
});

test("edge: refuses a worker that is not a key", async () => {
	await assertRefused("--worker", ["Home"]);
});

test("edge: refuses a time that has no offset or is no time", async () => {
	await assertRefused("--available-at", [
		"2026-12-31",
		"2026-12-31 08:00",
		"tomorrow",
	]);
});
