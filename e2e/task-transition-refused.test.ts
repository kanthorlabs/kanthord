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

type Home = ReturnType<typeof createTaskHome>;

type Denied = { action: string; id: string; status: string };

const create = (home: Home) => {
	const task = mustCreateTask(home.path, {
		name: "reset-table",
		project: projectName,
	});
	return { id: task.id, folder: locateTask(home, task.id) };
};

const assertDenied = (home: Home, { action, id, status }: Denied) => {
	const folder = locateTask(home, id);
	const before = readTaskFile(folder, "state.json");

	const result = runTask(home.path, [action, id]);

	readRefusal(result, {
		code: "error.task.status.not_allowed",
		detail: { task: id, command: `task ${action}`, status },
		status: 1,
	});
	assert.equal(readTaskFile(folder, "state.json"), before);
};

test("refuses to resume a pending task and to pause a paused one", () => {
	using home = createTaskHome();
	const { id } = create(home);

	assertDenied(home, { action: "resume", id, status: "pending" });
	mustRunTask(home.path, ["pause", id]);
	assertDenied(home, { action: "pause", id, status: "paused" });
});

test("edge: refuses a task that does not exist and a wrong form", () => {
	using home = createTaskHome();
	const task = `${projectName}/reset-table`;

	for (const action of ["pause", "resume"]) {
		readRefusal(runTask(home.path, [action, task]), {
			code: "error.store.task.unknown",
			detail: { task },
			status: 1,
		});
		readRefusal(runTask(home.path, [action, "task_nope"]), {
			code: "error.cli.argument.invalid",
			detail: { argument: "task" },
			status: 2,
		});
	}
});

test("edge: refuses a task with a broken state", () => {
	using home = createTaskHome();
	const { id, folder } = create(home);
	const file = join(folder, "state.json");
	writeText(file, "{");

	for (const action of ["pause", "resume"]) {
		readRefusal(runTask(home.path, [action, id]), {
			code: "error.task.record.unreadable",
			detail: { file },
			status: 1,
		});
	}
	assert.equal(readTaskFile(folder, "state.json"), "{");
});
