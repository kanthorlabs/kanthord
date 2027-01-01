import assert from "node:assert/strict";
import { test } from "node:test";
import { readBoundState } from "./support/bind.ts";
import {
	createFirst,
	mustChangeProject,
	readStatus,
} from "./support/project-change.ts";
import { createTaskHome, mustRunTask, readStoreText } from "./support/task.ts";

test("starts a started project again and stops a stopped one again", async () => {
	await using home = await createTaskHome();
	const table = await createFirst(home.path, "reset-table");
	await mustChangeProject(home.path, "start");
	await mustRunTask(home.path, ["pause", table]);
	await mustRunTask(home.path, ["resume", table]);
	await createFirst(home.path, "reset-mail");
	const before = await readBoundState(home);

	const started = await mustChangeProject(home.path, "start");

	assert.equal(await readBoundState(home), before);
	assert.deepEqual(readStatus(started), {
		"reset-table": "available",
		"reset-mail": "available",
	});
	const stopped = await mustChangeProject(home.path, "stop");
	const storeText = await readStoreText(home.path);

	const again = await mustChangeProject(home.path, "stop");

	assert.deepEqual(again, stopped);
	assert.deepEqual(await readStoreText(home.path), storeText);
});
