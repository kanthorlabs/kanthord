import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { setMode } from "./support/file.ts";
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

const createStored = async () => {
	const home = await createTaskHome();
	const file = await writeTaskFile(home.path, taskText);
	const result = await createTask(home.path, file);
	assert.equal(result.status, 0, result.stderr);
	const id: string = JSON.parse(result.stdout).id;
	return Object.assign(home, { taskId: id });
};

test("refuses a second file with the same name and another title", async () => {
	await using home = await createStored();
	const file = await writeTaskFile(home.path, otherTitle);

	const result = await createTask(home.path, file);

	assertRefused(result, { code: taken, detail: { file, name } });
	assert.deepEqual(await listTask(home.path, home.id), [home.taskId]);
});

test("edge: refuses a dependency that no task has", async () => {
	await using home = await createStored();
	const other = taskText.replace(`name: ${name}`, "name: other");
	const file = await writeTaskFile(home.path, withDependency(other, "missing"));

	const result = await createTask(home.path, file);

	assertRefused(result, {
		code: unknown,
		detail: { file, dependency: "missing" },
	});
	assert.deepEqual(await listTask(home.path, home.id), [home.taskId]);
});

test("edge: keeps the name of a task with a broken state.json", async () => {
	await using home = await createStored();
	const folder = locateTask(home, home.taskId);
	await writeText(join(folder, "state.json"), "junk");
	const file = await writeTaskFile(home.path, otherTitle);

	const result = await createTask(home.path, file);

	assertRefused(result, { code: taken, detail: { file, name } });
});

test("edge: skips a task whose record.md cannot be read", async () => {
	await using home = await createStored();
	const record = join(locateTask(home, home.taskId), "record.md");
	const file = await writeTaskFile(home.path, otherTitle);
	await setMode(record, 0);

	const locked = await createTask(home.path, file);

	assert.equal(locked.status, 0, locked.stderr);
	await writeText(
		join(locateTask(home, JSON.parse(locked.stdout).id), "record.md"),
		"junk",
	);
	const broken = await createTask(home.path, file);
	assert.equal(broken.status, 0, broken.stderr);
	assert.equal((await listTask(home.path, home.id)).length, 3);
});

test("edge: reports the branch, the name and each dependency at once", async () => {
	await using home = await createStored();
	const file = await writeTaskFile(
		home.path,
		withDependency(otherTitle, "missing, second").replace(
			"ref_target: null",
			"ref_target: release",
		),
	);

	const result = await createTask(home.path, file);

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
