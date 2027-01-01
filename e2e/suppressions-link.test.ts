import assert from "node:assert/strict";
import { test } from "node:test";
import { listPluginRefusal, listScriptRefusal } from "./support/refusal.ts";
import { runStaticCheck } from "./support/repository.ts";

const branchCode = [
	"export const read = (isSet: boolean) => {",
	"\tif (isSet) return 1;",
	"\telse return 2;",
	"};",
	"",
].join("\n");

test("accepts a .gitignore that is a file, and a link with another name that points to it", async () => {
	const result = await runStaticCheck(
		{
			".gitignore": "built/\n",
			"built/item.ts": branchCode,
			"src/count.ts": "export const count = 1;\n",
		},
		{
			targetByLink: { "src/list": "../.gitignore" },
			trackedList: [".gitignore", "src/count.ts", "src/list"],
		},
	);
	assert.equal(result.status, 0, result.output);
});

test("edge: refuses a link named .gitignore at the root, which hides a tracked file from Biome", async () => {
	const result = await runStaticCheck(
		{ "lib/list": "src/read.ts\n", "src/read.ts": branchCode },
		{
			targetByLink: { ".gitignore": "lib/list" },
			trackedList: ["src/read.ts"],
		},
	);
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(listPluginRefusal(result.output), [], result.output);
	assert.deepEqual(
		listScriptRefusal(result.output, "suppressions"),
		[".gitignore"],
		result.output,
	);
});

test("edge: refuses a link named .gitignore in a folder, tracked or not, also without its target", async () => {
	const result = await runStaticCheck(
		{ "lib/list": "read.ts\n", "src/count.ts": "export const count = 1;\n" },
		{
			targetByLink: {
				"lib/.gitignore": "missing",
				"src/.gitignore": "../lib/list",
			},
			trackedList: ["src/.gitignore"],
		},
	);
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(
		listScriptRefusal(result.output, "suppressions"),
		["lib/.gitignore", "src/.gitignore"],
		result.output,
	);
});
