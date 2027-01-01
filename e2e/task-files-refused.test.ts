import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { readLineList } from "./support/home.ts";
import {
	createTaskHome,
	createTaskList,
	listTask,
	taskText,
	writeNamedFile,
	writeVariant,
} from "./support/task.ts";

const taken = "error.task.name.taken";

const invalid = "error.task.record.invalid";

const unknownBinding = "error.task.binding.unknown";

const wrongLimit = taskText.replace("limits_time: 60m", "limits_time: 1.5h");

const listError = (result: Awaited<ReturnType<typeof createTaskList>>) => {
	assert.equal(result.status, 1, `${result.stderr}${result.stdout}`);
	assert.equal(result.stdout, "");
	return readLineList(result.stderr).map(({ code, detail }) => ({
		code,
		detail,
	}));
};

test("prints each error of each file and stores nothing", async () => {
	await using home = await createTaskHome();
	const first = await writeVariant(home.path, {
		name: "first",
		text: wrongLimit,
	});
	const valid = await writeNamedFile(home.path, "valid");
	const second = await writeVariant(home.path, {
		name: "second",
		text: taskText
			.replace("name: api", "name: web")
			.replace("name: luna", "name: sol"),
	});

	const result = await createTaskList(home.path, [first, valid, second]);

	assert.deepEqual(listError(result), [
		{ code: invalid, detail: { file: first, property: "limits_time" } },
		{
			code: unknownBinding,
			detail: { file: second, kind: "repository", binding: "web" },
		},
		{
			code: unknownBinding,
			detail: { file: second, kind: "llm", binding: "sol" },
		},
	]);
	assert.deepEqual(await listTask(home.path, home.id), []);
});

test("edge: refuses the name of the second of two files", async () => {
	await using home = await createTaskHome();
	const first = await writeNamedFile(home.path, "first");
	const second = await writeVariant(home.path, {
		name: "second",
		text: taskText.replace("password-reset-endpoint", "first"),
	});

	const result = await createTaskList(home.path, [first, second]);

	assert.deepEqual(listError(result), [
		{ code: taken, detail: { file: second, name: "first" } },
	]);
	const twice = await createTaskList(home.path, [first, first]);
	assert.deepEqual(listError(twice), [
		{ code: taken, detail: { file: first, name: "first" } },
	]);
	assert.deepEqual(await listTask(home.path, home.id), []);
});

test("edge: refuses the name of a file with a wrong form and of one after it", async () => {
	await using home = await createTaskHome();
	const first = await writeVariant(home.path, {
		name: "first",
		text: wrongLimit,
	});
	const second = await writeVariant(home.path, {
		name: "second",
		text: taskText.replace("password-reset-endpoint", "first"),
	});
	const third = await writeVariant(home.path, {
		name: "third",
		text: wrongLimit.replace("password-reset-endpoint", "first"),
	});

	const result = await createTaskList(home.path, [first, second, third]);

	assert.deepEqual(listError(result), [
		{ code: invalid, detail: { file: first, property: "limits_time" } },
		{ code: taken, detail: { file: second, name: "first" } },
		{ code: invalid, detail: { file: third, property: "limits_time" } },
		{ code: taken, detail: { file: third, name: "first" } },
	]);
	assert.deepEqual(await listTask(home.path, home.id), []);
});

test("edge: prints the errors of the branch of each file and of a missing file", async () => {
	await using home = await createTaskHome();
	const gone = taskText.replace("ref_target: null", "ref_target: gone");
	const first = await writeVariant(home.path, { name: "first", text: gone });
	const missing = join(home.path, "missing.md");
	const second = await writeVariant(home.path, { name: "second", text: gone });

	const result = await createTaskList(home.path, [first, missing, second]);

	const detail = { repository: "local/api", branch: "gone" };
	const code = "error.repository.branch.unknown";
	assert.deepEqual(listError(result), [
		{ code, detail: { file: first, ...detail } },
		{ code: "error.task.record.unreadable", detail: { file: missing } },
		{ code, detail: { file: second, ...detail } },
	]);
	assert.deepEqual(await listTask(home.path, home.id), []);
});
