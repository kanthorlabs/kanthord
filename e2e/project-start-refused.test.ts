import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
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

test("refuses a project that does not exist", () => {
	using home = createTaskHome();

	for (const action of actionList) {
		const argumentList = ["--json", "project", action, "billing"];
		const result = runAtHome(home.path, argumentList);

		assertRefused(result, {
			code: "error.store.project.unknown",
			detail: { project: "billing" },
		});
	}
});

const assertBothRefused = (status: (typeof actionList)[number]) => {
	using home = createTaskHome();
	createFirst(home.path, "reset-table");
	const broken = createFirst(home.path, "reset-mail");
	mustChangeProject(home.path, status);
	const file = join(locateTask(home, broken), "state.json");
	writeText(file, "{");
	const before = readStoreText(home.path);

	for (const action of actionList) {
		const result = changeProject(home.path, action);

		assertRefused(result, {
			code: "error.task.record.unreadable",
			detail: { file },
		});
	}
	assert.deepEqual(readStoreText(home.path), before);
};

test("edge: refuses both while a task cannot be read and writes nothing", () => {
	for (const status of actionList) {
		assertBothRefused(status);
	}
});

test("edge: refuses to write a locked project and moves no task", () => {
	using home = createTaskHome();
	createFirst(home.path, "reset-table");
	const file = join(locateProject(home.path, home.id), "state.json");
	writeFileSync(`${file}.lock`, "other");
	const before = readStoreText(home.path);

	const result = changeProject(home.path, "start");

	assertRefused(result, {
		code: "error.store.project.locked",
		detail: { file },
	});
	assert.deepEqual(readStoreText(home.path), before);
});
