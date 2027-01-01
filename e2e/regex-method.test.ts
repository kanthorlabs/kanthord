import assert from "node:assert/strict";
import { test } from "node:test";
import { listPluginRefusal } from "./support/refusal.ts";
import { runStaticCheck } from "./support/repository.ts";

const comment = "// allow-regex: a run of letters";

test("accepts a string for match or search below the comment, and for replace or split", async () => {
	const result = await runStaticCheck({
		"lib/text.ts": [
			comment,
			'export const first = "aab".match("a+");',
			comment,
			'export const second = "aab".search(`a+`);',
			'export const third = "aab"',
			`\t${comment}`,
			'\t.match("a+");',
			'export const fourth = "aab".replace("a+", "b");',
			'export const fifth = "aab".replaceAll("a", "b");',
			'export const sixth = "aab".split("a");',
			'const seventh = (pattern: string) => "aab".match(pattern);',
			'export const eighth = seventh("a");',
			"",
		].join("\n"),
	});
	assert.equal(result.status, 0, result.output);
});

test("edge: refuses a string for match or search without the comment", async () => {
	const result = await runStaticCheck({
		"src/match.ts": 'export const first = "aab".match("a+");\n',
		"src/search.ts": 'export const first = "aab".search("a+");\n',
		"src/template.ts": "export const first = 'aab'.match(`a+`);\n",
		"lib/substitution.ts": `const read = (end: string) => 'aab'.match(\`a+\${end}\`);\n`,
		"lib/optional.ts": 'const read = (text?: string) => text?.match("a+");\n',
		"src/computed.ts": 'export const first = "aab"["match"]("a+");\n',
		"src/wrapped.ts": 'export const first = "aab".match("a+" as string);\n',
		"src/later.ts": `${comment}\nexport const first = "aab"\n\t.match("a+");\n`,
		"lib/built.ts": 'const read = (end: string) => "aab".match("a" + end);\n',
	});
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(
		listPluginRefusal(result.output),
		[
			"lib/optional.ts:1 regex",
			"lib/substitution.ts:1 regex",
			"src/computed.ts:1 regex",
			"src/later.ts:1 comments",
			"src/later.ts:3 regex",
			"src/match.ts:1 regex",
			"src/search.ts:1 regex",
			"src/template.ts:1 regex",
			"src/wrapped.ts:1 regex",
		],
		result.output,
	);
});

test("edge: refuses a string for match or search in a test, also with the comment", async () => {
	const caseTest =
		'import { test } from "node:test";\n\ntest("reads", () => {});\n';
	const result = await runStaticCheck({
		"e2e/match.test.ts": `${comment}\nexport const first = "aab".match("a+");\n${caseTest}`,
		"e2e/search.test.ts": `export const first = "aab".search("a+");\n${caseTest}`,
	});
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(
		listPluginRefusal(result.output),
		[
			"e2e/match.test.ts:1 comments",
			"e2e/match.test.ts:2 regex",
			"e2e/search.test.ts:1 regex",
		],
		result.output,
	);
});
