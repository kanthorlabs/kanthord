import assert from "node:assert/strict";
import { test } from "node:test";
import { listPluginRefusal } from "./support/refusal.ts";
import { runStaticCheck } from "./support/repository.ts";

test("accepts a file with #! and text that only looks like a comment", () => {
	const result = runStaticCheck({
		"src/command.ts": [
			"#!/usr/bin/env node",
			'export const url = "file:///tmp/*store*/";',
			"",
		].join("\n"),
	});
	assert.equal(result.status, 0, result.output);
});

test("edge: refuses a line comment and a block comment at every place", () => {
	const result = runStaticCheck({
		"src/line.ts": "// count\nexport const count = 1;\n",
		"src/block.ts": "export const count = 1;\n/* count */\n",
		"src/trailing.ts": "export const count = 1; // count\n",
		"src/inline.ts": "export const count = [/* none */];\n",
		"src/document.ts":
			"#!/usr/bin/env node\n/**\n * The count.\n */\nexport const count = 1;\n",
		"src/declaration.d.ts": "// count\nexport declare const count: number;\n",
		"src/script.cjs": "module.exports = 1; // count\n",
		"src/marker.ts": "// allow-regex: a letter\nexport const letter = /a/;\n",
	});
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(
		listPluginRefusal(result.output),
		[
			"src/block.ts:2 comments",
			"src/declaration.d.ts:1 comments",
			"src/document.ts:2 comments",
			"src/inline.ts:1 comments",
			"src/line.ts:1 comments",
			"src/marker.ts:1 comments",
			"src/script.cjs:1 comments",
			"src/trailing.ts:1 comments",
		],
		result.output,
	);
});
