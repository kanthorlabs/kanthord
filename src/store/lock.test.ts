import assert from "node:assert/strict";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { open } from "./open.ts";
import { notFound, type RecordFile } from "./store.ts";

const recordFile: RecordFile = {
	kind: "project",
	key: "project_a",
	file: "state",
};

test("upsert gives locked while the lock exists and changes nothing", async (context) => {
	const folder = await mkdtemp(join(tmpdir(), "kanthord-store-"));
	context.after(() => rm(folder, { recursive: true, force: true }));
	const store = open(pathToFileURL(folder).href);
	const path = store.locate(recordFile);
	await store.upsert(recordFile, "first\n", { ifVersion: "absent" });
	const found = await store.get(recordFile);
	assert.ok(found !== notFound);
	await writeFile(`${path}.lock`, "held");

	const result = await store.upsert(recordFile, "second\n", {
		ifVersion: found.version,
	});

	assert.equal(result, "locked");
	assert.equal(await readFile(path, "utf8"), "first\n");
	assert.equal(await readFile(`${path}.lock`, "utf8"), "held");
	const nameList = await readdir(dirname(path));
	assert.deepEqual(nameList.toSorted(), ["state.json", "state.json.lock"]);
});
