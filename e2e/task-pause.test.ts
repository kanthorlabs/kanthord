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

type Home = Awaited<ReturnType<typeof createTaskHome>>;

const readState = async (folder: string) =>
	JSON.parse(await readTaskFile(folder, "state.json"));

const createOld = async (home: Home) => {
	const task = await mustCreateTask(home.path, {
		name: "reset-table",
		project: projectName,
	});
	const folder = locateTask(home, task.id);
	const file = join(folder, "state.json");
	const stored = JSON.parse(await readTaskFile(folder, "state.json"));
	const state = {
		...stored,
		worker_id: "homelab",
		used_time: 5,
		used_retry: 2,
		available_at: 1,
		updated_at: 1,
	};
	await changeFile(file, {
		from: await readTaskFile(folder, "state.json"),
		to: JSON.stringify(state),
	});
	return { id: task.id, folder, state };
};

test("pauses a pending task and resumes it", async () => {
	await using home = await createTaskHome();
	const { id, folder, state } = await createOld(home);
	const record = await readTaskFile(folder, "record.md");
	const beforePause = Date.now();

	const paused = JSON.parse(await mustRunTask(home.path, ["pause", id]));

	const { updated_at } = paused.state;
	assert.ok(updated_at >= beforePause && updated_at <= Date.now());
	assert.deepEqual(paused.state, { ...state, status: "paused", updated_at });
	assert.deepEqual(await readState(folder), paused.state);
	assert.deepEqual(paused.waiting, []);
	const beforeResume = Date.now();

	const resumed = JSON.parse(
		await mustRunTask(home.path, ["resume", `${projectName}/reset-table`]),
	);

	const { available_at } = resumed.state;
	assert.ok(available_at >= beforeResume && available_at <= Date.now());
	assert.deepEqual(resumed.state, {
		...state,
		status: "pending",
		available_at,
		updated_at: available_at,
	});
	assert.deepEqual(await readState(folder), resumed.state);
	assert.deepEqual(resumed.waiting, [{ reason: "project_stopped" }]);
	assert.equal(await readTaskFile(folder, "record.md"), record);
	const shown = await mustRunTask(home.path, ["get", id]);
	assert.deepEqual(JSON.parse(shown), resumed);
});
