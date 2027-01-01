import assert from "node:assert/strict";
import { test } from "node:test";
import { readRefusal } from "./support/remote.ts";
import { createTaskHome, readStoreText, runTask } from "./support/task.ts";
import {
	createUpdatable,
	listError,
	retitle,
	sortError,
	writeChanged,
} from "./support/task-update.ts";

const usedCommand = "  used-link: node --test e2e/reset-used.test.ts\n";

const unmatched = "error.task.criterion.unmatched";

const commented: [string, string] = ["kind: coding", "kind: coding # the kind"];

test("refuses a Criterion without its command and writes nothing", async () => {
	await using home = await createTaskHome();
	const { id } = await createUpdatable(home);
	const file = await writeChanged(home.path, [retitle, [usedCommand, ""]]);
	const before = await readStoreText(home.path);

	const result = await runTask(home.path, ["update", id, file]);

	readRefusal(result, {
		code: unmatched,
		detail: { file, key: "used-link" },
		status: 1,
	});
	assert.deepEqual(await readStoreText(home.path), before);
});

test("edge: refuses a comment after a value", async () => {
	await using home = await createTaskHome();
	const { id } = await createUpdatable(home);
	const file = await writeChanged(home.path, [retitle, commented]);
	const before = await readStoreText(home.path);

	const result = await runTask(home.path, ["update", id, file]);

	assert.deepEqual(listError(result), [
		{ code: "error.task.comment.inline", detail: { file, line: 4 } },
	]);
	assert.deepEqual(await readStoreText(home.path), before);
});

test("edge: refuses a branch that the repository does not have", async () => {
	await using home = await createTaskHome();
	const { id } = await createUpdatable(home);
	const file = await writeChanged(home.path, [
		["ref_target: null", "ref_target: release"],
	]);
	const before = await readStoreText(home.path);

	const result = await runTask(home.path, ["update", id, file]);

	assert.deepEqual(
		listError(result),
		sortError([
			{
				code: "error.repository.branch.unknown",
				detail: { file, repository: "local/api", branch: "release" },
			},
			{
				code: "error.task.field.immutable",
				detail: { file, property: "bindings.repository.ref_target" },
			},
		]),
		result.stderr,
	);
	assert.deepEqual(await readStoreText(home.path), before);
});

test("edge: names a changed part next to the errors of the form", async () => {
	await using home = await createTaskHome();
	const { id } = await createUpdatable(home);
	const file = await writeChanged(home.path, [
		commented,
		[usedCommand, ""],
		["labels: {}", "labels: { os: linux }"],
	]);

	const result = await runTask(home.path, ["update", id, file]);

	assert.deepEqual(
		listError(result),
		sortError([
			{ code: "error.task.comment.inline", detail: { file, line: 4 } },
			{ code: unmatched, detail: { file, key: "used-link" } },
			{
				code: "error.task.field.immutable",
				detail: { file, property: "labels" },
			},
		]),
		result.stderr,
	);
});

test("edge: prints only that a file cannot be read", async () => {
	await using home = await createTaskHome();
	const { id } = await createUpdatable(home);
	const file = `${home.path}/missing.md`;

	const result = await runTask(home.path, ["update", id, file]);

	readRefusal(result, {
		code: "error.task.record.unreadable",
		detail: { file },
		status: 1,
	});
});
