import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { runAtHome, writeText } from "./support/home.ts";
import { assertRefused, locateProject } from "./support/project.ts";
import {
	changeProject,
	createFirst,
	mustChangeProject,
} from "./support/project-change.ts";
import { createTaskHome, locateTask, readStoreText } from "./support/task.ts";

const actionList = ["start", "stop"] as const;

test("refuses a project that does not exist", async () => {
	await using home = await createTaskHome();

	for (const action of actionList) {
		const argumentList = ["--json", "project", action, "billing"];
		const result = await runAtHome(home.path, argumentList);

		assertRefused(result, {
			code: "error.store.project.unknown",
			detail: { project: "billing" },
		});
	}
});

const assertBothRefused = async (status: (typeof actionList)[number]) => {
	await using home = await createTaskHome();
	await createFirst(home.path, "reset-table");
	const broken = await createFirst(home.path, "reset-mail");
	await mustChangeProject(home.path, status);
	const file = join(locateTask(home, broken), "state.json");
	await writeText(file, "{");
	const before = await readStoreText(home.path);

	for (const action of actionList) {
		const result = await changeProject(home.path, action);

		assertRefused(result, {
			code: "error.task.record.unreadable",
			detail: { file },
		});
	}
	assert.deepEqual(await readStoreText(home.path), before);
};

test("edge: refuses both while a task cannot be read and writes nothing", async () => {
	for (const status of actionList) {
		await assertBothRefused(status);
	}
});

test("edge: refuses to write a locked project and moves no task", async () => {
	await using home = await createTaskHome();
	await createFirst(home.path, "reset-table");
	const file = join(locateProject(home.path, home.id), "state.json");
	await writeText(`${file}.lock`, "other");
	const before = await readStoreText(home.path);

	const result = await changeProject(home.path, "start");

	assertRefused(result, {
		code: "error.store.project.locked",
		detail: { file },
	});
	assert.deepEqual(await readStoreText(home.path), before);
});
