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

const showTask = (home: string, id: string) =>
	JSON.parse(mustRunTask(home, ["get", id]));

test("starts a project and stops it again", () => {
	using home = createTaskHome();
	const table = createFirst(home.path, "reset-table");
	const endpoint = createDependent(home.path);
	const report = createAhead(home.path);
	const mail = createFirst(home.path, "reset-mail");
	mustRunTask(home.path, ["pause", mail]);
	const beforeStart = Date.now();

	const started = mustChangeProject(home.path, "start");

	const { status, updated_at } = started.state;
	assert.equal(status, "started");
	assert.ok(updated_at >= beforeStart && updated_at <= Date.now());
	assert.deepEqual(readStatus(started), {
		"reset-table": "available",
		"reset-endpoint": "pending",
		"reset-report": "pending",
		"reset-mail": "paused",
	});
	const shown = showProject(home.path, projectName);
	assert.deepEqual(JSON.parse(shown.stdout), started);
	assert.equal(readTaskState(home, table).status, "available");
	assert.deepEqual(showTask(home.path, endpoint).waiting, [
		{
			reason: "dependency_unfinished",
			dependency: "reset-table",
			status: "available",
		},
	]);
	const { waiting, state } = showTask(home.path, report);
	assert.deepEqual(waiting, [
		{ reason: "available_at_ahead", available_at: state.available_at },
	]);

	const stopped = mustChangeProject(home.path, "stop");

	assert.equal(stopped.state.status, "stopped");
	assert.deepEqual(readStatus(stopped), {
		"reset-table": "pending",
		"reset-endpoint": "pending",
		"reset-report": "pending",
		"reset-mail": "paused",
	});
	assert.equal(readTaskState(home, table).status, "pending");
});

test("edge: prints text for a person without --json", () => {
	using home = createTaskHome();
	createFirst(home.path, "reset-table");

	const result = runAtHome(home.path, ["project", "start", home.id]);

	assert.equal(result.status, 0, result.stderr);
	for (const word of ["started", "reset-table", "available"]) {
		assert.ok(result.stdout.includes(word), result.stdout);
	}
});
