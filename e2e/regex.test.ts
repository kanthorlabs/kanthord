import assert from "node:assert/strict";
import { test } from "node:test";
import { listPluginRefusal } from "./support/refusal.ts";
import { runStaticCheck } from "./support/repository.ts";

const caseTest =
	'import { test } from "node:test";\n\ntest("reads", () => {});\n';

test("accepts code without a regular expression", async () => {
	const result = await runStaticCheck({
		"lib/text.ts": [
			'export const partList = "a/b/c".split("/");',
			"export const half = 4 / 2 / 1;",
			"const isPattern = (value: unknown) => value instanceof RegExp;",
			'export const found = isPattern("a");',
			'export const text = "new RegExp(/a/)";',
			"",
		].join("\n"),
	});
	assert.equal(result.status, 0, result.output);
});

test("edge: refuses a literal and every RegExp call", async () => {
	const result = await runStaticCheck({
		"src/literal.ts": "export const letter = /a/;\n",
		"src/argument.ts": 'export const partList = "a b".split(/ /);\n',
		"src/call.ts": 'export const letter = RegExp("a");\n',
		"src/construct.ts": 'export const letter = new RegExp("a");\n',
		"src/global.ts": 'export const letter = new globalThis.RegExp("a");\n',
		"src/script.cjs": "module.exports = /a/;\n",
		"e2e/letter.test.ts": `export const letter = /a/;\n${caseTest}`,
	});
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(
		listPluginRefusal(result.output),
		[
			"e2e/letter.test.ts:1 regex",
			"src/argument.ts:1 regex",
			"src/call.ts:1 regex",
			"src/construct.ts:1 regex",
			"src/global.ts:1 regex",
			"src/literal.ts:1 regex",
			"src/script.cjs:1 regex",
		],
		result.output,
	);
});

test("edge: skips the temporary runner", async () => {
	const result = await runStaticCheck({
		".agents/skills/kanthord/scripts/run.ts": "export const letter = /a/;\n",
		".agents/skills/sample/scripts/run.ts": "export const letter = /a/;\n",
	});
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(
		listPluginRefusal(result.output),
		[".agents/skills/sample/scripts/run.ts:1 regex"],
		result.output,
	);
});
