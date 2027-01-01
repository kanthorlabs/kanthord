import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { projectName } from "./support/bind.ts";
import { writeText } from "./support/home.ts";
import { readRefusal } from "./support/remote.ts";
import {
	createTaskHome,
	locateTask,
	mustCreateTask,
	mustRunTask,
	readTaskFile,
	runTask,
} from "./support/task.ts";

type Home = Awaited<ReturnType<typeof createTaskHome>>;

type Denied = { action: string; id: string; status: string };

const create = async (home: Home) => {
	const task = await mustCreateTask(home.path, {
		name: "reset-table",
		project: projectName,
	});
	return { id: task.id, folder: locateTask(home, task.id) };
};

const assertDenied = async (home: Home, { action, id, status }: Denied) => {
	const folder = locateTask(home, id);
	const before = await readTaskFile(folder, "state.json");

	const result = await runTask(home.path, [action, id]);

	readRefusal(result, {
		code: "error.task.status.not_allowed",
		detail: { task: id, command: `task ${action}`, status },
		status: 1,
	});
	assert.equal(await readTaskFile(folder, "state.json"), before);
};

test("refuses to resume a pending task and to pause a paused one", async () => {
	await using home = await createTaskHome();
	const { id } = await create(home);

	await assertDenied(home, { action: "resume", id, status: "pending" });
	await mustRunTask(home.path, ["pause", id]);
	await assertDenied(home, { action: "pause", id, status: "paused" });
});

test("edge: refuses a task that does not exist and a wrong form", async () => {
	await using home = await createTaskHome();
	const task = `${projectName}/reset-table`;

	for (const action of ["pause", "resume"]) {
		readRefusal(await runTask(home.path, [action, task]), {
			code: "error.store.task.unknown",
			detail: { task },
			status: 1,
		});
		readRefusal(await runTask(home.path, [action, "task_nope"]), {
			code: "error.cli.argument.invalid",
			detail: { argument: "task" },
			status: 2,
		});
	}
});

test("edge: refuses a task with a broken state", async () => {
	await using home = await createTaskHome();
	const { id, folder } = await create(home);
	const file = join(folder, "state.json");
	await writeText(file, "{");

	for (const action of ["pause", "resume"]) {
		readRefusal(await runTask(home.path, [action, id]), {
			code: "error.task.record.unreadable",
			detail: { file },
			status: 1,
		});
	}
	assert.equal(await readTaskFile(folder, "state.json"), "{");
});
