import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { open } from "./open.ts";

const projectKey = "project_01a2a0a9-8db5-7000-8000-000000000001";

test("the interface is the documented one, and open gives a store that locates each file", async (context) => {
	const folder = await mkdtemp(join(tmpdir(), "kanthord-store-"));
	context.after(() => rm(folder, { recursive: true, force: true }));
	const source = await readFile(new URL("store.ts", import.meta.url), "utf8");
	const document = await readFile(
		new URL("../../docs/reference/store.md", import.meta.url),
		"utf8",
	);
	const block = document
		.split("## The interface")[1]
		?.split("```ts\n")[1]
		?.split("```")[0];
	assert.equal(source, block);

	const store = open(pathToFileURL(folder).href);
	assert.equal(
		store.locate({ kind: "repository", key: "acme/api", file: "record" }),
		join(folder, "repository", "acme", "api", "record.md"),
	);
	assert.equal(
		store.locate({ kind: "repository", key: "acme/api", file: "state" }),
		join(folder, "repository", "acme", "api", "state.json"),
	);
	assert.equal(
		store.locate({ kind: "project", key: projectKey, file: "record" }),
		join(folder, "project", projectKey, "record.md"),
	);
	assert.equal(
		store.locate({ kind: "project", key: projectKey, file: "state" }),
		join(folder, "project", projectKey, "state.json"),
	);
});

test("edge: open refuses a URL of another scheme", () => {
	assert.throws(() => open("https://example.com/store"));
});
