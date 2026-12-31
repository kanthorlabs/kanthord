import assert from "node:assert/strict";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { projectName } from "./support/bind.ts";
import { readRefusal } from "./support/remote.ts";
import {
	createTaskHome,
	locateTask,
	mustCreateTask,
	readTaskFile,
	runTask,
} from "./support/task.ts";

test("refuses to write a locked state and leaves it and the lock", () => {
	using home = createTaskHome();
	const { id } = mustCreateTask(home.path, {
		name: "reset-table",
		project: projectName,
	});
	const folder = locateTask(home, id);
	const stateFile = join(folder, "state.json");
	const lockFile = `${stateFile}.lock`;
	writeFileSync(lockFile, "other");
	const before = readTaskFile(folder, "state.json");

	const result = runTask(home.path, ["pause", id]);

	readRefusal(result, {
		code: "error.store.task.locked",
		detail: { file: stateFile },
		status: 1,
	});
	assert.equal(readTaskFile(folder, "state.json"), before);
	assert.equal(readFileSync(lockFile, "utf8"), "other");
	assert.deepEqual(readdirSync(folder).sort(), [
		"record.md",
		"state.json",
		"state.json.lock",
	]);
});
