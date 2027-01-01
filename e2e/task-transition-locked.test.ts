import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { projectName } from "./support/bind.ts";
import { writeText } from "./support/home.ts";
import { listFile, readRefusal } from "./support/remote.ts";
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
	writeText(lockFile, "other");
	const before = readTaskFile(folder, "state.json");

	const result = runTask(home.path, ["pause", id]);

	readRefusal(result, {
		code: "error.store.task.locked",
		detail: { file: stateFile },
		status: 1,
	});
	assert.equal(readTaskFile(folder, "state.json"), before);
	assert.equal(readTaskFile(folder, "state.json.lock"), "other");
	assert.deepEqual(listFile(folder), [
		"record.md",
		"state.json",
		"state.json.lock",
	]);
});
