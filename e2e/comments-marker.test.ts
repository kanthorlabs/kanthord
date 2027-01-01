import assert from "node:assert/strict";
import { test } from "node:test";
import { listPluginRefusal } from "./support/refusal.ts";
import { runStaticCheck } from "./support/repository.ts";

const comment = "// allow-regex: a letter";

const caseTest =
	'import { test } from "node:test";\n\ntest("reads", () => {});\n';

test("accepts the comment on the line above a regular expression", async () => {
	const result = await runStaticCheck({
		"lib/letter.ts": [
			comment,
			"export const first = /a/;",
			comment,
			"const second = (text: string) => new RegExp(text);",
			comment,
			'export const third = "aab".search("a");',
			'export const fourth = second("a");',
			"",
		].join("\n"),
	});
	assert.equal(result.status, 0, result.output);
});

test("edge: refuses the comment where no expression follows on the next line", async () => {
	const result = await runStaticCheck({
		"src/plain.ts": `${comment}\nexport const first = 1;\n`,
		"src/end.ts": `export const first = 1;\n${comment}\n`,
		"src/blank.ts": `${comment}\n\nexport const first = /a/;\n`,
		"src/double.ts": `${comment}\n${comment}\nexport const first = /a/;\n`,
		"src/later.ts": `${comment}\nexport const letterList = [\n\t/a/,\n];\n`,
		"src/replace.ts": `${comment}\nexport const first = "aab".replace("a", "b");\n`,
		"lib/name.ts": `${comment}\nconst read = (part: string) => "aab".match(part);\n`,
		"lib/instance.ts": `${comment}\nconst read = (value: unknown) => value instanceof RegExp;\n`,
	});
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(
		listPluginRefusal(result.output),
		[
			"lib/instance.ts:1 comments",
			"lib/name.ts:1 comments",
			"src/blank.ts:1 comments",
			"src/blank.ts:3 regex",
			"src/double.ts:1 comments",
			"src/end.ts:2 comments",
			"src/later.ts:1 comments",
			"src/later.ts:3 regex",
			"src/plain.ts:1 comments",
			"src/replace.ts:1 comments",
		],
		result.output,
	);
});

test("edge: refuses the comment in a test file", async () => {
	const result = await runStaticCheck({
		"e2e/letter.test.ts": `${comment}\nexport const first = /a/;\n${caseTest}`,
		"e2e/count.test.ts": `${comment}\nexport const first = 1;\n${caseTest}`,
	});
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(
		listPluginRefusal(result.output),
		[
			"e2e/count.test.ts:1 comments",
			"e2e/letter.test.ts:1 comments",
			"e2e/letter.test.ts:2 regex",
		],
		result.output,
	);
});
