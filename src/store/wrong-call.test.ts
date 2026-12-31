import assert from "node:assert/strict";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { open } from "./open.ts";
import { notFound, type RecordFile, type Store } from "./store.ts";

const projectState: RecordFile = {
	kind: "project",
	key: "project_a",
	file: "state",
};

const fill = async (store: Store) => {
	const fileList: RecordFile[] = [
		projectState,
		{ kind: "project", key: "project_a", file: "record" },
		{ kind: "task", key: "project_a/task_a", file: "record" },
		{ kind: "task", key: "project_a/task_a", file: "state" },
	];
	for (const recordFile of fileList) {
		await store.upsert(recordFile, "first\n", { ifVersion: "absent" });
	}
	const found = await store.get(projectState);
	assert.ok(found !== notFound);
	return found.version;
};

const snapshot = async (folder: string) => {
	const entryList = await readdir(folder, {
		recursive: true,
		withFileTypes: true,
	});
	const lineList = await Promise.all(
		entryList.map(async (entry) => {
			const path = join(entry.parentPath, entry.name);
			return entry.isFile() ? `${path}: ${await readFile(path, "utf8")}` : path;
		}),
	);
	return lineList.toSorted();
};

test("a wrong call makes the method throw, and nothing is created or removed", async (context) => {
	const folder = await mkdtemp(join(tmpdir(), "kanthord-store-"));
	context.after(() => rm(folder, { recursive: true, force: true }));
	const store = open(pathToFileURL(folder).href);
	const version = await fill(store);
	const before = await snapshot(folder);
	const collectionList = [
		'{ "kind": "task" }',
		'{ "kind": "project", "parent": "project_a" }',
	];
	const recordFileList = [
		'{ "kind": "repository", "key": "acme/api", "file": "state" }',
		'{ "kind": "task", "key": "project_a", "file": "state" }',
		'{ "kind": "task", "key": "project_a/..", "file": "state" }',
	];

	for (const text of collectionList) {
		await assert.rejects(store.list(JSON.parse(text)), text);
	}
	for (const text of recordFileList) {
		await assert.rejects(store.get(JSON.parse(text)), text);
		await assert.rejects(
			store.upsert(JSON.parse(text), "second\n", { ifVersion: "absent" }),
			text,
		);
		assert.throws(() => store.locate(JSON.parse(text)), text);
	}
	await assert.rejects(
		store.delete(JSON.parse(JSON.stringify(projectState)), {
			ifVersion: version,
		}),
	);

	assert.deepEqual(await snapshot(folder), before);
});

test("edge: a part that is empty or . and a wrong number of parts throw", async (context) => {
	const folder = await mkdtemp(join(tmpdir(), "kanthord-store-"));
	context.after(() => rm(folder, { recursive: true, force: true }));
	const store = open(pathToFileURL(folder).href);
	const version = await fill(store);
	const before = await snapshot(folder);
	const keyList = [
		"project_a/",
		"/task_a",
		"project_a/.",
		"../task_a",
		"project_a/task_a/execution_a",
	];
	const parentList = ["..", ".", "project_a/task_a"];

	for (const key of keyList) {
		const stateFile = { kind: "task", key, file: "state" } as const;
		await assert.rejects(store.delete(stateFile, { ifVersion: version }), key);
		await assert.rejects(
			store.upsert(stateFile, "second\n", { ifVersion: "absent" }),
			key,
		);
	}
	for (const parent of parentList) {
		await assert.rejects(store.list({ kind: "task", parent }), parent);
	}
	await assert.rejects(store.list({ kind: "execution", parent: "project_a" }));

	assert.deepEqual(await snapshot(folder), before);
});
