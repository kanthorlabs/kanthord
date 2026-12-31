import assert from "node:assert/strict";
import { chmodSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { readLineList, writeText } from "./support/home.ts";
import { assertRefused } from "./support/project.ts";
import {
	createTask,
	createTaskHome,
	listTask,
	locateTask,
	taskText,
	writeTaskFile,
} from "./support/task.ts";

const name = "password-reset-endpoint";

const taken = "error.task.name.taken";

const unknown = "error.task.dependency.unknown";

const otherTitle = taskText.replace(
	"# Add the password reset endpoint",
	"# Another title",
);

const withDependency = (text: string, dependencyList: string) =>
	text.replace("dependencies: []", `dependencies: [${dependencyList}]`);

const createStored = () => {
	const home = createTaskHome();
	const file = writeTaskFile(home.path, taskText);
	const result = createTask(home.path, file);
	assert.equal(result.status, 0, result.stderr);
	const id: string = JSON.parse(result.stdout).id;
	return Object.assign(home, { taskId: id });
};

test("refuses a second file with the same name and another title", () => {
	using home = createStored();
	const file = writeTaskFile(home.path, otherTitle);

	const result = createTask(home.path, file);

	assertRefused(result, { code: taken, detail: { file, name } });
	assert.deepEqual(listTask(home.path, home.id), [home.taskId]);
});

test("edge: refuses a dependency that no task has and one that a task has", () => {
	using home = createStored();
	const other = taskText.replace(`name: ${name}`, "name: other");

	for (const [list, dependency] of [
		["missing", "missing"],
		[name, name],
	] as const) {
		const file = writeTaskFile(home.path, withDependency(other, list));

		const result = createTask(home.path, file);

		assertRefused(result, { code: unknown, detail: { file, dependency } });
	}
	assert.deepEqual(listTask(home.path, home.id), [home.taskId]);
});

test("edge: keeps the name of a task with a broken state.json", () => {
	using home = createStored();
	const folder = locateTask(home, home.taskId);
	writeText(join(folder, "state.json"), "junk");
	const file = writeTaskFile(home.path, otherTitle);

	const result = createTask(home.path, file);

	assertRefused(result, { code: taken, detail: { file, name } });
});

test("edge: skips a task whose record.md cannot be read", () => {
	using home = createStored();
	const record = join(locateTask(home, home.taskId), "record.md");
	const file = writeTaskFile(home.path, otherTitle);
	chmodSync(record, 0);

	const locked = createTask(home.path, file);

	assert.equal(locked.status, 0, locked.stderr);
	writeText(
		join(locateTask(home, JSON.parse(locked.stdout).id), "record.md"),
		"junk",
	);
	const broken = createTask(home.path, file);
	assert.equal(broken.status, 0, broken.stderr);
	assert.equal(listTask(home.path, home.id).length, 3);
});

test("edge: reports the branch, the name and each dependency at once", () => {
	using home = createStored();
	const file = writeTaskFile(
		home.path,
		withDependency(otherTitle, "missing, second").replace(
			"ref_target: null",
			"ref_target: release",
		),
	);

	const result = createTask(home.path, file);

	assert.equal(result.status, 1, result.stdout);
	assert.deepEqual(
		readLineList(result.stderr).map(({ code, detail }) => ({ code, detail })),
		[
			{
				code: "error.repository.branch.unknown",
				detail: { file, repository: "local/api", branch: "release" },
			},
			{ code: taken, detail: { file, name } },
			{ code: unknown, detail: { file, dependency: "missing" } },
			{ code: unknown, detail: { file, dependency: "second" } },
		],
	);
});
