import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { projectName } from "./support/bind.ts";
import {
	changeFile,
	createTaskHome,
	locateTask,
	mustCreateTask,
	mustRunTask,
	readTaskFile,
} from "./support/task.ts";

type Home = ReturnType<typeof createTaskHome>;

const readState = (folder: string) =>
	JSON.parse(readTaskFile(folder, "state.json"));

const createOld = (home: Home) => {
	const task = mustCreateTask(home.path, {
		name: "reset-table",
		project: projectName,
	});
	const folder = locateTask(home, task.id);
	const file = join(folder, "state.json");
	const stored = JSON.parse(readTaskFile(folder, "state.json"));
	const state = {
		...stored,
		worker_id: "homelab",
		used_time: 5,
		used_retry: 2,
		available_at: 1,
		updated_at: 1,
	};
	changeFile(file, {
		from: readTaskFile(folder, "state.json"),
		to: JSON.stringify(state),
	});
	return { id: task.id, folder, state };
};

test("pauses a pending task and resumes it", () => {
	using home = createTaskHome();
	const { id, folder, state } = createOld(home);
	const record = readTaskFile(folder, "record.md");
	const beforePause = Date.now();

	const paused = JSON.parse(mustRunTask(home.path, ["pause", id]));

	const { updated_at } = paused.state;
	assert.ok(updated_at >= beforePause && updated_at <= Date.now());
	assert.deepEqual(paused.state, { ...state, status: "paused", updated_at });
	assert.deepEqual(readState(folder), paused.state);
	assert.deepEqual(paused.waiting, []);
	const beforeResume = Date.now();

	const resumed = JSON.parse(
		mustRunTask(home.path, ["resume", `${projectName}/reset-table`]),
	);

	const { available_at } = resumed.state;
	assert.ok(available_at >= beforeResume && available_at <= Date.now());
	assert.deepEqual(resumed.state, {
		...state,
		status: "pending",
		available_at,
		updated_at: available_at,
	});
	assert.deepEqual(readState(folder), resumed.state);
	assert.deepEqual(resumed.waiting, [{ reason: "project_stopped" }]);
	assert.equal(readTaskFile(folder, "record.md"), record);
	const shown = mustRunTask(home.path, ["get", id]);
	assert.deepEqual(JSON.parse(shown), resumed);
});
