import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { open } from "./open.ts";
import { fileList, notFound } from "./store.ts";

const put = async (path: string, text: string) => {
	await mkdir(dirname(path), { recursive: true });
	await writeFile(path, text);
};

test("upsert, get, locate and list work for the tasks and the executions", async (context) => {
	const folder = await mkdtemp(join(tmpdir(), "kanthord-store-"));
	context.after(() => rm(folder, { recursive: true, force: true }));
	const store = open(pathToFileURL(folder).href);
	const taskFolder = join(folder, "project", "project_a", "task", "task_b");
	const executionFolder = join(taskFolder, "execution", "execution_b");
	const targetList = [
		{ kind: "task", key: "project_a/task_b", folder: taskFolder },
		{
			kind: "execution",
			key: "project_a/task_b/execution_b",
			folder: executionFolder,
		},
	] as const;

	const caseList = targetList.flatMap((target) =>
		fileList.map((file) => ({ ...target, file })),
	);

	for (const { kind, key, file, folder: targetFolder } of caseList) {
		const recordFile = { kind, key, file };
		const name = file === "record" ? "record.md" : "state.json";
		const text = `${kind} ${file}\n`;
		assert.equal(store.locate(recordFile), join(targetFolder, name));
		assert.equal(
			await store.upsert(recordFile, text, { ifVersion: "absent" }),
			"written",
		);
		const found = await store.get(recordFile);
		assert.ok(found !== notFound);
		assert.equal(found.text, text);
	}
	for (const key of ["project_a/task_a", "project_a/task_C"]) {
		await store.upsert({ kind: "task", key, file: "record" }, "task\n", {
			ifVersion: "absent",
		});
	}
	for (const id of ["execution_a", "execution_C"]) {
		const key = `project_a/task_b/${id}`;
		await store.upsert(
			{ kind: "execution", key, file: "record" },
			"execution\n",
			{ ifVersion: "absent" },
		);
	}

	assert.deepEqual(await store.list({ kind: "task", parent: "project_a" }), [
		"project_a/task_C",
		"project_a/task_a",
		"project_a/task_b",
	]);
	assert.deepEqual(
		await store.list({ kind: "execution", parent: "project_a/task_b" }),
		[
			"project_a/task_b/execution_C",
			"project_a/task_b/execution_a",
			"project_a/task_b/execution_b",
		],
	);
});

test("edge: list skips a folder without a record.md and a file", async (context) => {
	const folder = await mkdtemp(join(tmpdir(), "kanthord-store-"));
	context.after(() => rm(folder, { recursive: true, force: true }));
	const store = open(pathToFileURL(folder).href);
	const taskList = join(folder, "project", "project_a", "task");
	const executionList = join(taskList, "task_a", "execution");
	await put(join(taskList, ".DS_Store"), "");
	await put(join(taskList, "task_a", "state.json"), "{}");
	await put(join(executionList, ".DS_Store"), "");
	await put(join(executionList, "execution_a", "state.json"), "{}");

	assert.deepEqual(await store.list({ kind: "task", parent: "project_a" }), []);
	assert.deepEqual(
		await store.list({ kind: "execution", parent: "project_a/task_a" }),
		[],
	);
});

test("edge: list of a parent that does not exist is empty", async (context) => {
	const folder = await mkdtemp(join(tmpdir(), "kanthord-store-"));
	context.after(() => rm(folder, { recursive: true, force: true }));
	const store = open(pathToFileURL(folder).href);

	assert.deepEqual(await store.list({ kind: "task", parent: "project_a" }), []);
	assert.deepEqual(
		await store.list({ kind: "execution", parent: "project_a/task_a" }),
		[],
	);
});
