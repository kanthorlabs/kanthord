import assert from "node:assert/strict";
import { test } from "node:test";
import { projectName } from "./support/bind.ts";
import { listExecution, readExecutionFile } from "./support/execution.ts";
import {
	createTaskHome,
	locateTask,
	mustCreateTask,
	mustRunTask,
} from "./support/task.ts";

type Blocking = { folder: string; id: string };

type Blocked = { id: string; note: string };

const block = async (home: string, { id, note }: Blocked) => {
	const line = await mustRunTask(home, ["block", id, "--note", note]);
	const executionId: string = JSON.parse(line).state.execution_id;
	return executionId;
};

const readNote = async ({ folder, id }: Blocking) => {
	const file = { id, name: "state.json" };
	return JSON.parse(await readExecutionFile(folder, file)).error.detail.note;
};

test("keeps the first execution when a task is blocked again", async () => {
	await using home = await createTaskHome();
	const { id } = await mustCreateTask(home.path, {
		name: "reset-table",
		project: projectName,
	});
	const folder = locateTask(home, id);
	const first = await block(home.path, { id, note: "first note" });
	await mustRunTask(home.path, ["unblock", id]);

	const second = await block(home.path, { id, note: "second note" });

	assert.notEqual(second, first);
	assert.deepEqual(await listExecution(folder), [first, second].sort());
	assert.equal(await readNote({ folder, id: first }), "first note");
	assert.equal(await readNote({ folder, id: second }), "second note");
	const shown = JSON.parse(await mustRunTask(home.path, ["get", id]));
	assert.equal(shown.state.execution_id, second);
});
