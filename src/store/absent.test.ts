import assert from "node:assert/strict";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { open } from "./open.ts";
import type { RecordFile } from "./store.ts";

const recordFile: RecordFile = {
	kind: "repository",
	key: "acme/api",
	file: "record",
};

test("upsert with absent writes the file and the folders above it", async (context) => {
	const folder = await mkdtemp(join(tmpdir(), "kanthord-store-"));
	context.after(() => rm(folder, { recursive: true, force: true }));
	const store = open(pathToFileURL(join(folder, "store")).href);
	const path = store.locate(recordFile);

	const result = await store.upsert(recordFile, "first\n", {
		ifVersion: "absent",
	});

	assert.equal(result, "written");
	assert.equal(await readFile(path, "utf8"), "first\n");
	assert.deepEqual(await readdir(dirname(path)), ["record.md"]);
});

test("edge: a second call for the same file gives conflict and leaves the first text", async (context) => {
	const folder = await mkdtemp(join(tmpdir(), "kanthord-store-"));
	context.after(() => rm(folder, { recursive: true, force: true }));
	const store = open(pathToFileURL(folder).href);
	const path = store.locate(recordFile);
	await store.upsert(recordFile, "first\n", { ifVersion: "absent" });

	const result = await store.upsert(recordFile, "second\n", {
		ifVersion: "absent",
	});

	assert.equal(result, "conflict");
	assert.equal(await readFile(path, "utf8"), "first\n");
	assert.deepEqual(await readdir(dirname(path)), ["record.md"]);
});

test("edge: of 10 calls that start together, exactly one writes", async (context) => {
	const folder = await mkdtemp(join(tmpdir(), "kanthord-store-"));
	context.after(() => rm(folder, { recursive: true, force: true }));
	const store = open(pathToFileURL(folder).href);
	const path = store.locate(recordFile);
	const textList = Array.from({ length: 10 }, (_, index) => `text ${index}\n`);

	const resultList = await Promise.all(
		textList.map((text) =>
			store.upsert(recordFile, text, { ifVersion: "absent" }),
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
	assert.deepEqual(await readdir(dirname(path)), ["record.md"]);
});
