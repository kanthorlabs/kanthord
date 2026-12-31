import assert from "node:assert/strict";
import { test } from "node:test";
import { readBoundState } from "./support/bind.ts";
import {
	createFirst,
	mustChangeProject,
	readStatus,
} from "./support/project-change.ts";
import { createTaskHome, mustRunTask, readStoreText } from "./support/task.ts";

test("starts a started project again and stops a stopped one again", () => {
	using home = createTaskHome();
	const table = createFirst(home.path, "reset-table");
	mustChangeProject(home.path, "start");
	mustRunTask(home.path, ["pause", table]);
	mustRunTask(home.path, ["resume", table]);
	createFirst(home.path, "reset-mail");
	const before = readBoundState(home);

	const started = mustChangeProject(home.path, "start");

	assert.equal(readBoundState(home), before);
	assert.deepEqual(readStatus(started), {
		"reset-table": "available",
		"reset-mail": "available",
	});
	const stopped = mustChangeProject(home.path, "stop");
	const storeText = readStoreText(home.path);

	const again = mustChangeProject(home.path, "stop");

	assert.deepEqual(again, stopped);
	assert.deepEqual(readStoreText(home.path), storeText);
});
