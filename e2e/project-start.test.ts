import assert from "node:assert/strict";
import { test } from "node:test";
import { projectName } from "./support/bind.ts";
import { runAtHome } from "./support/home.ts";
import {
	createAhead,
	createDependent,
	createFirst,
	mustChangeProject,
	readStatus,
	readTaskState,
} from "./support/project-change.ts";
import { showProject } from "./support/project-store.ts";
import { createTaskHome, mustRunTask } from "./support/task.ts";

const showTask = async (home: string, id: string) =>
	JSON.parse(await mustRunTask(home, ["get", id]));

test("starts a project and stops it again", async () => {
	await using home = await createTaskHome();
	const table = await createFirst(home.path, "reset-table");
	const endpoint = await createDependent(home.path);
	const report = await createAhead(home.path);
	const mail = await createFirst(home.path, "reset-mail");
	await mustRunTask(home.path, ["pause", mail]);
	const beforeStart = Date.now();

	const started = await mustChangeProject(home.path, "start");

	const { status, updated_at } = started.state;
	assert.equal(status, "started");
	assert.ok(updated_at >= beforeStart && updated_at <= Date.now());
	assert.deepEqual(readStatus(started), {
		"reset-table": "available",
		"reset-endpoint": "pending",
		"reset-report": "pending",
		"reset-mail": "paused",
	});
	const shown = await showProject(home.path, projectName);
	assert.deepEqual(JSON.parse(shown.stdout), started);
	assert.equal((await readTaskState(home, table)).status, "available");
	assert.deepEqual((await showTask(home.path, endpoint)).waiting, [
		{
			reason: "dependency_unfinished",
			dependency: "reset-table",
			status: "available",
		},
	]);
	const { waiting, state } = await showTask(home.path, report);
	assert.deepEqual(waiting, [
		{ reason: "available_at_ahead", available_at: state.available_at },
	]);

	const stopped = await mustChangeProject(home.path, "stop");

	assert.equal(stopped.state.status, "stopped");
	assert.deepEqual(readStatus(stopped), {
		"reset-table": "pending",
		"reset-endpoint": "pending",
		"reset-report": "pending",
		"reset-mail": "paused",
	});
	assert.equal((await readTaskState(home, table)).status, "pending");
});

test("edge: prints text for a person without --json", async () => {
	await using home = await createTaskHome();
	await createFirst(home.path, "reset-table");

	const result = await runAtHome(home.path, ["project", "start", home.id]);

	assert.equal(result.status, 0, result.stderr);
	for (const word of ["started", "reset-table", "available"]) {
		assert.ok(result.stdout.includes(word), result.stdout);
	}
});
