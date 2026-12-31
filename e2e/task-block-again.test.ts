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

const block = (home: string, { id, note }: Blocked) => {
	const line = mustRunTask(home, ["block", id, "--note", note]);
	const executionId: string = JSON.parse(line).state.execution_id;
	return executionId;
};

const readNote = ({ folder, id }: Blocking) => {
	const file = { id, name: "state.json" };
	return JSON.parse(readExecutionFile(folder, file)).error.detail.note;
};

test("keeps the first execution when a task is blocked again", () => {
	using home = createTaskHome();
	const { id } = mustCreateTask(home.path, {
		name: "reset-table",
		project: projectName,
	});
	const folder = locateTask(home, id);
	const first = block(home.path, { id, note: "first note" });
	mustRunTask(home.path, ["unblock", id]);

	const second = block(home.path, { id, note: "second note" });

	assert.notEqual(second, first);
	assert.deepEqual(listExecution(folder), [first, second].sort());
	assert.equal(readNote({ folder, id: first }), "first note");
	assert.equal(readNote({ folder, id: second }), "second note");
	const shown = JSON.parse(mustRunTask(home.path, ["get", id]));
	assert.equal(shown.state.execution_id, second);
});
