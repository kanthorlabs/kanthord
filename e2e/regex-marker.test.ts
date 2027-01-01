import assert from "node:assert/strict";
import { test } from "node:test";
import { listPluginRefusal } from "./support/refusal.ts";
import { runStaticCheck } from "./support/repository.ts";

const marked = "// allow-regex: a letter\nexport const letter = /a/;\n";

test("accepts an expression below the comment with its reason", async () => {
	const result = await runStaticCheck({
		"src/first-line.ts": marked,
		"src/script.ts": `#!/usr/bin/env node\n${marked}`,
		"lib/inside.ts": [
			'export const partList = "a b"',
			"\t// allow-regex: a space",
			"\t.split(/ /);",
			"",
			"export const letter =",
			"\t// allow-regex: a long list of letters that does not fit into the first line",
			"\t/abcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyz/;",
			"",
			"// allow-regex: a letter from a text",
			"const other = (text: string) => new RegExp(text);",
			'export const built = other("a");',
			"",
		].join("\n"),
	});
	assert.equal(result.status, 0, result.output);
});

test("edge: refuses an expression in a test, also with the comment", async () => {
	const caseTest =
		'import { test } from "node:test";\n\ntest("reads", () => {});\n';
	const result = await runStaticCheck({
		"e2e/letter.test.ts": `${marked}${caseTest}`,
	});
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(
		listPluginRefusal(result.output),
		["e2e/letter.test.ts:1 comments", "e2e/letter.test.ts:2 regex"],
		result.output,
	);
});

test("edge: refuses a comment without a reason", async () => {
	const result = await runStaticCheck({
		"src/empty.ts": "// allow-regex:\nexport const letter = /a/;\n",
		"src/bare.ts": "// allow-regex\nexport const letter = /a/;\n",
	});
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(
		listPluginRefusal(result.output),
		[
			"src/bare.ts:1 comments",
			"src/bare.ts:2 regex",
			"src/empty.ts:1 comments",
			"src/empty.ts:2 regex",
		],
		result.output,
	);
});

test("edge: refuses an expression when the line above it is not the comment", async () => {
	const result = await runStaticCheck({
		"src/blank.ts": `${marked}\nexport const other = /b/;\n`,
		"src/second.ts": `${marked}export const other = /b/;\n`,
		"src/later.ts":
			"// allow-regex: a letter\nexport const letterList = [/b/,\n\t/a/,\n];\n",
		"src/template.ts":
			"// allow-regex: a letter\nexport const partList = [/b/, `a\nb`.split(/a/)];\n",
		"src/trailing.ts":
			"export const count = 1; // allow-regex: a letter\nexport const letter = /a/;\n",
	});
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(
		listPluginRefusal(result.output),
		[
			"src/blank.ts:4 regex",
			"src/later.ts:3 regex",
			"src/second.ts:3 regex",
			"src/template.ts:3 regex",
			"src/trailing.ts:1 comments",
			"src/trailing.ts:2 regex",
		],
		result.output,
	);
});
