import assert from "node:assert/strict";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { open } from "./open.ts";
import { notFound, type RecordFile, type Store } from "./store.ts";

const recordFile: RecordFile = {
	kind: "project",
	key: "project_a",
	file: "state",
};

const create = async (store: Store) => {
	await store.upsert(recordFile, "first\n", { ifVersion: "absent" });
	const found = await store.get(recordFile);
	assert.ok(found !== notFound);
	return found.version;
};

test("upsert with the version that get gave replaces the text", async (context) => {
	const folder = await mkdtemp(join(tmpdir(), "kanthord-store-"));
	context.after(() => rm(folder, { recursive: true, force: true }));
	const store = open(pathToFileURL(folder).href);
	const path = store.locate(recordFile);
	const version = await create(store);

	const result = await store.upsert(recordFile, "second\n", {
		ifVersion: version,
	});

	assert.equal(result, "written");
	assert.equal(await readFile(path, "utf8"), "second\n");
	assert.deepEqual(await readdir(dirname(path)), ["state.json"]);
});

test("edge: an older version gives conflict and changes nothing", async (context) => {
	const folder = await mkdtemp(join(tmpdir(), "kanthord-store-"));
	context.after(() => rm(folder, { recursive: true, force: true }));
	const store = open(pathToFileURL(folder).href);
	const path = store.locate(recordFile);
	const version = await create(store);
	await store.upsert(recordFile, "second\n", { ifVersion: version });

	const result = await store.upsert(recordFile, "third\n", {
		ifVersion: version,
	});

	assert.equal(result, "conflict");
	assert.equal(await readFile(path, "utf8"), "second\n");
	assert.deepEqual(await readdir(dirname(path)), ["state.json"]);
});

test("edge: a file that does not exist gives conflict and is not created", async (context) => {
	const folder = await mkdtemp(join(tmpdir(), "kanthord-store-"));
	context.after(() => rm(folder, { recursive: true, force: true }));
	const store = open(pathToFileURL(folder).href);
	const version = await create(store);

	const result = await store.upsert(
		{ ...recordFile, file: "record" },
		"second\n",
		{ ifVersion: version },
	);

	assert.equal(result, "conflict");
	assert.deepEqual(await readdir(dirname(store.locate(recordFile))), [
		"state.json",
	]);
});

test("edge: a folder that does not exist gives conflict and is not created", async (context) => {
	const folder = await mkdtemp(join(tmpdir(), "kanthord-store-"));
	context.after(() => rm(folder, { recursive: true, force: true }));
	const store = open(pathToFileURL(folder).href);

	const result = await store.upsert(recordFile, "second\n", {
		ifVersion: "0".repeat(64),
	});

	assert.equal(result, "conflict");
	assert.deepEqual(await readdir(folder), []);
});

test("edge: of 10 calls with one version that start together, exactly one writes", async (context) => {
	const folder = await mkdtemp(join(tmpdir(), "kanthord-store-"));
	context.after(() => rm(folder, { recursive: true, force: true }));
	const store = open(pathToFileURL(folder).href);
	const path = store.locate(recordFile);
	const version = await create(store);
	const textList = Array.from({ length: 10 }, (_, index) => `text ${index}\n`);

	const resultList = await Promise.all(
		textList.map((text) =>
			store.upsert(recordFile, text, { ifVersion: version }),
		),
	);

	assert.deepEqual(resultList.toSorted(), [
		...Array<string>(9).fill("conflict"),
		"written",
	]);
	assert.equal(
		await readFile(path, "utf8"),
		textList[resultList.indexOf("written")],
	);
	assert.deepEqual(await readdir(dirname(path)), ["state.json"]);
});
