import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { load } from "./load.ts";
import { open } from "./open.ts";
import type { RecordFile } from "./store.ts";

const recordFile: RecordFile = {
	kind: "project",
	key: "project_b",
	file: "record",
};

const put = async (path: string, text: string) => {
	await mkdir(dirname(path), { recursive: true });
	await writeFile(path, text);
};

test("get gives the text and its version, and list gives the sorted keys", async (context) => {
	const folder = await mkdtemp(join(tmpdir(), "kanthord-store-"));
	context.after(() => rm(folder, { recursive: true, force: true }));
	const store = open(pathToFileURL(folder).href);
	const path = store.locate(recordFile);

	await put(path, "first\n");
	const first = await store.get(recordFile);
	assert.deepEqual(first, {
		text: "first\n",
		version: createHash("sha256").update("first\n").digest("hex"),
	});
	await put(path, "second\n");
	const second = await store.get(recordFile);
	assert.notDeepEqual(second, first);
	await put(path, "first\n");
	assert.deepEqual(await store.get(recordFile), first);
	assert.equal(await load(path), "first\n");

	await put(join(folder, "project", "project_a", "record.md"), "a");
	await put(join(folder, "project", "project_C", "record.md"), "c");
	await put(join(folder, "repository", "acme", "web", "record.md"), "web");
	await put(join(folder, "repository", "acme", "api", "record.md"), "api");
	await put(join(folder, "repository", "Zeta", "cli", "record.md"), "cli");
	assert.deepEqual(await store.list({ kind: "project" }), [
		"project_C",
		"project_a",
		"project_b",
	]);
	assert.deepEqual(await store.list({ kind: "repository" }), [
		"Zeta/cli",
		"acme/api",
		"acme/web",
	]);
});

test("edge: a file that does not exist gives not_found", async (context) => {
	const folder = await mkdtemp(join(tmpdir(), "kanthord-store-"));
	context.after(() => rm(folder, { recursive: true, force: true }));
	const store = open(pathToFileURL(folder).href);
	assert.equal(await store.get(recordFile), "not_found");
	assert.equal(await load(join(folder, "missing.md")), "not_found");
});

test("edge: list skips a folder without a record.md and a file at each level", async (context) => {
	const folder = await mkdtemp(join(tmpdir(), "kanthord-store-"));
	context.after(() => rm(folder, { recursive: true, force: true }));
	const store = open(pathToFileURL(folder).href);
	await put(join(folder, "project", ".DS_Store"), "");
	await put(join(folder, "project", "project_a", "state.json"), "{}");
	await put(join(folder, "repository", ".DS_Store"), "");
	await put(join(folder, "repository", "acme", ".DS_Store"), "");
	await put(join(folder, "repository", "acme", "api", "state.json"), "{}");
	assert.deepEqual(await store.list({ kind: "project" }), []);
	assert.deepEqual(await store.list({ kind: "repository" }), []);
});

test("edge: list of a store folder that does not exist is empty", async (context) => {
	const folder = await mkdtemp(join(tmpdir(), "kanthord-store-"));
	context.after(() => rm(folder, { recursive: true, force: true }));
	const store = open(pathToFileURL(join(folder, "missing")).href);
	assert.deepEqual(await store.list({ kind: "project" }), []);
	assert.deepEqual(await store.list({ kind: "repository" }), []);
});
