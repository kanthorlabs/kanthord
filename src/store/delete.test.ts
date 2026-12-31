import assert from "node:assert/strict";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { open } from "./open.ts";
import { notFound, type StateFile, type Store } from "./store.ts";

const key = "project_a/task_a";

const stateFile: StateFile = { kind: "task", key, file: "state" };

const read = async (store: Store) => {
	const found = await store.get(stateFile);
	assert.ok(found !== notFound);
	return found.version;
};

const fill = async (store: Store) => {
	const params = { ifVersion: "absent" };
	await store.upsert({ kind: "task", key, file: "record" }, "task\n", params);
	await store.upsert(stateFile, "first\n", params);
	for (const id of ["execution_a", "execution_b"]) {
		const target = { kind: "execution", key: `${key}/${id}` } as const;
		await store.upsert({ ...target, file: "record" }, "record\n", params);
		await store.upsert({ ...target, file: "state" }, "state\n", params);
	}
	return read(store);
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

test("delete with the version that get gave removes the folder of the task", async (context) => {
	const folder = await mkdtemp(join(tmpdir(), "kanthord-store-"));
	context.after(() => rm(folder, { recursive: true, force: true }));
	const store = open(pathToFileURL(folder).href);
	const version = await fill(store);
	const taskFolder = dirname(store.locate(stateFile));

	const result = await store.delete(stateFile, { ifVersion: version });

	assert.equal(result, "deleted");
	assert.deepEqual(await readdir(dirname(taskFolder)), []);
	assert.deepEqual(await store.list({ kind: "task", parent: "project_a" }), []);
	assert.equal(await store.get(stateFile), "not_found");
});

test("edge: an older version and absent give conflict and change nothing", async (context) => {
	const folder = await mkdtemp(join(tmpdir(), "kanthord-store-"));
	context.after(() => rm(folder, { recursive: true, force: true }));
	const store = open(pathToFileURL(folder).href);
	const version = await fill(store);
	await store.upsert(stateFile, "second\n", { ifVersion: version });
	const before = await snapshot(folder);

	for (const ifVersion of [version, "absent"]) {
		assert.equal(await store.delete(stateFile, { ifVersion }), "conflict");
	}

	assert.deepEqual(await snapshot(folder), before);
});

test("edge: a task that does not exist gives conflict and creates nothing", async (context) => {
	const folder = await mkdtemp(join(tmpdir(), "kanthord-store-"));
	context.after(() => rm(folder, { recursive: true, force: true }));
	const store = open(pathToFileURL(folder).href);
	const version = await fill(store);
	const before = await snapshot(folder);

	const result = await store.delete(
		{ ...stateFile, key: "project_a/task_b" },
		{ ifVersion: version },
	);

	assert.equal(result, "conflict");
	assert.deepEqual(await snapshot(folder), before);
});

test("edge: a task folder without a state.json gives conflict and keeps the folder", async (context) => {
	const folder = await mkdtemp(join(tmpdir(), "kanthord-store-"));
	context.after(() => rm(folder, { recursive: true, force: true }));
	const store = open(pathToFileURL(folder).href);
	const version = await fill(store);
	await rm(store.locate(stateFile));
	const before = await snapshot(folder);

	const result = await store.delete(stateFile, { ifVersion: version });

	assert.equal(result, "conflict");
	assert.deepEqual(await snapshot(folder), before);
});

test("edge: delete gives locked while the lock exists and changes nothing", async (context) => {
	const folder = await mkdtemp(join(tmpdir(), "kanthord-store-"));
	context.after(() => rm(folder, { recursive: true, force: true }));
	const store = open(pathToFileURL(folder).href);
	const version = await fill(store);
	await writeFile(`${store.locate(stateFile)}.lock`, "held");
	const before = await snapshot(folder);

	const result = await store.delete(stateFile, { ifVersion: version });

	assert.equal(result, "locked");
	assert.deepEqual(await snapshot(folder), before);
});
