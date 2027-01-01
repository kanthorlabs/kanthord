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

test("refuses to write a locked state and leaves it and the lock", async () => {
	await using home = await createTaskHome();
	const { id } = await mustCreateTask(home.path, {
		name: "reset-table",
		project: projectName,
	});
	const folder = locateTask(home, id);
	const stateFile = join(folder, "state.json");
	const lockFile = `${stateFile}.lock`;
	await writeText(lockFile, "other");
	const before = await readTaskFile(folder, "state.json");

	const result = await runTask(home.path, ["pause", id]);

	readRefusal(result, {
		code: "error.store.task.locked",
		detail: { file: stateFile },
		status: 1,
	});
	assert.equal(await readTaskFile(folder, "state.json"), before);
	assert.equal(await readTaskFile(folder, "state.json.lock"), "other");
	assert.deepEqual(await listFile(folder), [
		"record.md",
		"state.json",
		"state.json.lock",
	]);
});
