import assert from "node:assert/strict";
import { test } from "node:test";
import { listScriptRefusal } from "./support/refusal.ts";
import { runStaticCheck } from "./support/repository.ts";

const branchCode = [
	"export const read = (isSet: boolean) => {",
	"\tif (isSet) return 1;",
	"\telse return 2;",
	"};",
	"",
].join("\n");

test("accepts a .gitignore that names only files that git does not track", async () => {
	const result = await runStaticCheck(
		{
			".gitignore": "built/\n",
			"built/item.ts": branchCode,
			"src/ignore.ts": "export const count = 1;\n",
		},
		{ trackedList: [".gitignore", "src/ignore.ts"] },
	);
	assert.equal(result.status, 0, result.output);
});

test("edge: refuses a file named .ignore, at the root and in src/", async () => {
	const result = await runStaticCheck({
		".ignore": "read.ts\n",
		"src/.ignore": "read.ts\n",
		"src/read.ts": branchCode,
	});
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(
		listScriptRefusal(result.output, "suppressions"),
		[".ignore", "src/.ignore"],
		result.output,
	);
});

test("edge: refuses a link named .ignore, which Biome follows at the root", async () => {
	const result = await runStaticCheck(
		{ "lib/list": "read.ts\n", "src/read.ts": branchCode },
		{ targetByLink: { ".ignore": "lib/list" } },
	);
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(
		listScriptRefusal(result.output, "suppressions"),
		[".ignore"],
		result.output,
	);
});

test("edge: refuses a tracked file that a .gitignore at the root or in its folder names", async () => {
	const result = await runStaticCheck(
		{
			".gitignore": "lib/total.ts\n",
			"lib/total.ts": branchCode,
			"src/.gitignore": "read.ts\n",
			"src/read.ts": branchCode,
		},
		{ trackedList: ["lib/total.ts", "src/read.ts"] },
	);
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(
		listScriptRefusal(result.output, "suppressions"),
		["lib/total.ts", "src/read.ts"],
		result.output,
	);
});
