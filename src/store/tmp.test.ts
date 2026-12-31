import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { open } from "./open.ts";
import { type Collection, notFound, type RecordFile } from "./store.ts";

type Case = { collection: Collection; recordFile: RecordFile };

const nameRepository = (key: string): Case => ({
	collection: { kind: "repository" },
	recordFile: { kind: "repository", key, file: "record" },
});

const caseList: Case[] = [
	nameRepository("acme/api.tmp"),
	nameRepository("acme.tmp/api"),
	{
		collection: { kind: "project" },
		recordFile: { kind: "project", key: "project_a.tmp", file: "record" },
	},
	{
		collection: { kind: "execution", parent: "project_a/task_a" },
		recordFile: {
			kind: "execution",
			key: "project_a/task_a/execution_a.tmp",
			file: "record",
		},
	},
];

test("list and get give a record whose folder ends with .tmp", async (context) => {
	const folder = await mkdtemp(join(tmpdir(), "kanthord-store-"));
	context.after(() => rm(folder, { recursive: true, force: true }));
	const store = open(pathToFileURL(folder).href);

	for (const { collection, recordFile } of caseList) {
		const text = `${recordFile.key}\n`;
		await store.upsert(recordFile, text, { ifVersion: "absent" });

		assert.ok((await store.list(collection)).includes(recordFile.key));
		const found = await store.get(recordFile);
		assert.ok(found !== notFound);
		assert.equal(found.text, text);
	}
});

test("edge: list of the tasks does not give a folder that ends with .tmp and has a record.md", async (context) => {
	const folder = await mkdtemp(join(tmpdir(), "kanthord-store-"));
	context.after(() => rm(folder, { recursive: true, force: true }));
	const store = open(pathToFileURL(folder).href);
	for (const key of ["project_a/task_a", "project_a/task_b.x.tmp"]) {
		await store.upsert({ kind: "task", key, file: "record" }, "task\n", {
			ifVersion: "absent",
		});
	}

	assert.deepEqual(await store.list({ kind: "task", parent: "project_a" }), [
		"project_a/task_a",
	]);
});
