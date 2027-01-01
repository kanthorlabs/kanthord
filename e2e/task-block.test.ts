import assert from "node:assert/strict";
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
import { listFile } from "./support/remote.ts";
import {
	changeFile,
	createTaskHome,
	locateTask,
	mustCreateTask,
	mustRunTask,
	readTaskFile,
} from "./support/task.ts";

type Home = Awaited<ReturnType<typeof createTaskHome>>;

const idSchema = z.templateLiteral(["execution_", z.uuidv7()]);

const readState = async (folder: string) =>
	JSON.parse(await readTaskFile(folder, "state.json"));

const createOld = async (home: Home) => {
	const { id } = await mustCreateTask(home.path, {
		name: "reset-table",
		project: projectName,
	});
	const folder = locateTask(home, id);
	const from = await readTaskFile(folder, "state.json");
	const state = {
		...JSON.parse(from),
		worker_id: "homelab",
		used_time: 5,
		used_retry: 2,
		available_at: 1,
		updated_at: 1,
	};
	await changeFile(join(folder, "state.json"), {
		from,
		to: JSON.stringify(state),
	});
	return { id, folder, state };
};

test("blocks a pending task with a note and unblocks it", async () => {
	await using home = await createTaskHome();
	const { id, folder, state } = await createOld(home);
	const record = await readTaskFile(folder, "record.md");
	const note = 'The Requirement names "a file" that is gone: #12';
	const beforeBlock = Date.now();

	const blocked = JSON.parse(
		await mustRunTask(home.path, ["block", id, "--note", note]),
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
	assert.deepEqual(await readState(folder), blocked.state);
	assert.deepEqual(await listExecution(folder), [execution_id]);
	const executionFolder = locateExecution(folder, execution_id);
	assert.deepEqual(await listFile(executionFolder), [
		"record.md",
		"state.json",
	]);
	const file = { id: execution_id, name: "record.md" };
	assert.equal(
		await readExecutionFile(folder, file),
		`---\nid: ${execution_id}\ntask_id: ${id}\nworker_id: null\n---\n`,
	);
	const text = await readExecutionFile(folder, { ...file, name: "state.json" });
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
		await mustRunTask(home.path, ["unblock", `${projectName}/reset-table`]),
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
	assert.deepEqual(await readState(folder), unblocked.state);
	assert.equal(await readTaskFile(folder, "record.md"), record);
	assert.equal(
		await readExecutionFile(folder, { ...file, name: "state.json" }),
		text,
	);
	const shown = await mustRunTask(home.path, ["get", id]);
	assert.deepEqual(JSON.parse(shown), unblocked);
});

test("edge: blocks an available task", async () => {
	await using home = await createTaskHome();
	const { id } = await mustCreateTask(home.path, {
		name: "reset-table",
		project: projectName,
	});
	await mustChangeProject(home.path, "start");
	const folder = locateTask(home, id);
	assert.equal((await readState(folder)).status, "available");

	const blocked = JSON.parse(
		await mustRunTask(home.path, ["block", id, "--note", "wait"]),
	);

	assert.equal(blocked.state.status, "blocked");
	assert.deepEqual(await listExecution(folder), [blocked.state.execution_id]);
});
