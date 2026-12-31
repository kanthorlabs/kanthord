import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { z } from "zod";
import { projectName } from "./support/bind.ts";
import {
	listExecution,
	locateExecution,
	readExecutionFile,
} from "./support/execution.ts";
import { mustChangeProject } from "./support/project-change.ts";
import {
	changeFile,
	createTaskHome,
	locateTask,
	mustCreateTask,
	mustRunTask,
	readTaskFile,
} from "./support/task.ts";

type Home = ReturnType<typeof createTaskHome>;

const idSchema = z.templateLiteral(["execution_", z.uuidv7()]);

const readState = (folder: string) =>
	JSON.parse(readTaskFile(folder, "state.json"));

const createOld = (home: Home) => {
	const { id } = mustCreateTask(home.path, {
		name: "reset-table",
		project: projectName,
	});
	const folder = locateTask(home, id);
	const from = readTaskFile(folder, "state.json");
	const state = {
		...JSON.parse(from),
		worker_id: "homelab",
		used_time: 5,
		used_retry: 2,
		available_at: 1,
		updated_at: 1,
	};
	changeFile(join(folder, "state.json"), { from, to: JSON.stringify(state) });
	return { id, folder, state };
};

test("blocks a pending task with a note and unblocks it", () => {
	using home = createTaskHome();
	const { id, folder, state } = createOld(home);
	const record = readTaskFile(folder, "record.md");
	const note = 'The Requirement names "a file" that is gone: #12';
	const beforeBlock = Date.now();

	const blocked = JSON.parse(
		mustRunTask(home.path, ["block", id, "--note", note]),
	);

	const { execution_id, updated_at } = blocked.state;
	assert.ok(idSchema.safeParse(execution_id).success, execution_id);
	assert.ok(updated_at >= beforeBlock && updated_at <= Date.now());
	assert.deepEqual(blocked.state, {
		...state,
		status: "blocked",
		execution_id,
		updated_at,
	});
	assert.deepEqual(readState(folder), blocked.state);
	assert.deepEqual(listExecution(folder), [execution_id]);
	const executionFolder = locateExecution(folder, execution_id);
	assert.deepEqual(readdirSync(executionFolder).sort(), [
		"record.md",
		"state.json",
	]);
	const file = { id: execution_id, name: "record.md" };
	assert.equal(
		readExecutionFile(folder, file),
		`---\nid: ${execution_id}\ntask_id: ${id}\nworker_id: null\n---\n`,
	);
	const text = readExecutionFile(folder, { ...file, name: "state.json" });
	const execution = JSON.parse(text);
	assert.equal(text, `${JSON.stringify(execution, null, 2)}\n`);
	assert.ok(
		execution.updated_at >= beforeBlock && execution.updated_at <= Date.now(),
	);
	const { message } = execution.error;
	assert.ok(message !== "" && !message.includes("\n"), message);
	assert.deepEqual(execution, {
		outcome: null,
		error: {
			code: "error.execution.block.requested",
			message,
			detail: { note },
		},
		evidence: {},
		updated_at: execution.updated_at,
	});
	const beforeUnblock = Date.now();

	const unblocked = JSON.parse(
		mustRunTask(home.path, ["unblock", `${projectName}/reset-table`]),
	);

	const { available_at } = unblocked.state;
	assert.ok(available_at >= beforeUnblock && available_at <= Date.now());
	assert.deepEqual(unblocked.state, {
		...state,
		status: "pending",
		execution_id,
		used_time: 0,
		used_retry: 0,
		available_at,
		updated_at: available_at,
	});
	assert.deepEqual(readState(folder), unblocked.state);
	assert.equal(readTaskFile(folder, "record.md"), record);
	assert.equal(
		readExecutionFile(folder, { ...file, name: "state.json" }),
		text,
	);
	const shown = mustRunTask(home.path, ["get", id]);
	assert.deepEqual(JSON.parse(shown), unblocked);
});

test("edge: blocks an available task", () => {
	using home = createTaskHome();
	const { id } = mustCreateTask(home.path, {
		name: "reset-table",
		project: projectName,
	});
	mustChangeProject(home.path, "start");
	const folder = locateTask(home, id);
	assert.equal(readState(folder).status, "available");

	const blocked = JSON.parse(
		mustRunTask(home.path, ["block", id, "--note", "wait"]),
	);

	assert.equal(blocked.state.status, "blocked");
	assert.deepEqual(listExecution(folder), [blocked.state.execution_id]);
});
