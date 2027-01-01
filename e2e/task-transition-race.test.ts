import assert from "node:assert/strict";
import { test } from "node:test";
import { projectName } from "./support/bind.ts";
import {
	createTaskHome,
	locateTask,
	mustCreateTask,
	readTaskFile,
	startTask,
} from "./support/task.ts";

test("pauses a task once for 10 commands at the same moment", async () => {
	await using home = await createTaskHome();
	const { id } = await mustCreateTask(home.path, {
		name: "reset-table",
		project: projectName,
	});

	const resultList = await Promise.all(
		Array.from({ length: 10 }, () => startTask(home.path, ["pause", id])),
	);

	const refusedList = resultList.filter(({ status }) => status !== 0);
	assert.equal(refusedList.length, 9, JSON.stringify(resultList));
	for (const { status, stderr } of refusedList) {
		assert.equal(status, 1, stderr);
		const failure = JSON.parse(stderr);
		assert.equal(failure.code, "error.task.status.not_allowed", stderr);
		assert.deepEqual(failure.detail, {
			task: id,
			command: "task pause",
			status: "paused",
		});
	}
	const state = await readTaskFile(locateTask(home, id), "state.json");
	assert.equal(JSON.parse(state).status, "paused");
});
