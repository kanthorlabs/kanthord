import assert from "node:assert/strict";
import { test } from "node:test";
import { listPluginRefusal } from "./support/refusal.ts";
import { runStaticCheck } from "./support/repository.ts";

test("accepts RegExp where it gets no other name", async () => {
	const result = await runStaticCheck({
		"lib/pattern.ts": [
			"const isPattern = (value: unknown) => value instanceof RegExp;",
			"const escapeWord = (word: string) => RegExp.escape(word);",
			"export type Pattern = RegExp;",
			"export type Builder = typeof RegExp;",
			"// allow-regex: a letter from a text",
			"const build = (text: string) => new RegExp(text);",
			'export const resultList = [isPattern("a"), escapeWord("a"), build("a")];',
			"",
		].join("\n"),
	});
	assert.equal(result.status, 0, result.output);
});

test("edge: refuses RegExp under another name", async () => {
	const caseTest =
		'import { test } from "node:test";\n\ntest("reads", () => {});\n';
	const result = await runStaticCheck({
		"src/constant.ts":
			'const Build = RegExp;\nexport const letter = new Build("a+");\n',
		"src/argument.ts": 'export const partList = ["a+"].map(RegExp);\n',
		"src/shorthand.ts": "export const tool = { RegExp };\n",
		"src/member.ts": "export const Build = globalThis.RegExp;\n",
		"src/computed.ts": 'export const Build = globalThis["RegExp"];\n',
		"src/key.ts": "export const { RegExp: Build } = globalThis;\n",
		"src/binding.ts": "export const { RegExp } = globalThis;\n",
		"src/extended.ts": "export class Letter extends RegExp {}\n",
		"lib/left.ts": "export const isBuilt = RegExp instanceof Function;\n",
		"lib/dynamic.ts": 'const read = (key: "escape") => RegExp[key]("a");\n',
		"src/marked.ts": "// allow-regex: a letter\nexport const Build = RegExp;\n",
		"e2e/alias.test.ts": `export const Build = RegExp;\n${caseTest}`,
	});
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(
		listPluginRefusal(result.output),
		[
			"e2e/alias.test.ts:1 regex",
			"lib/dynamic.ts:1 regex",
			"lib/left.ts:1 boundaries",
			"lib/left.ts:1 regex",
			"src/argument.ts:1 regex",
			"src/binding.ts:1 regex",
			"src/computed.ts:1 regex",
			"src/constant.ts:1 regex",
			"src/extended.ts:1 regex",
			"src/key.ts:1 regex",
			"src/marked.ts:1 comments",
			"src/marked.ts:2 regex",
			"src/member.ts:1 regex",
			"src/shorthand.ts:1 regex",
		],
		result.output,
	);
});

test("edge: judges a direct call of RegExp as an expression", async () => {
	const result = await runStaticCheck({
		"src/call.ts": 'export const letter = RegExp("a");\n',
		"src/global.ts": 'export const letter = globalThis.RegExp("a");\n',
		"src/computed.ts": 'export const letter = globalThis["RegExp"]("a");\n',
		"src/wrapped.ts":
			'export const letter = (RegExp as RegExpConstructor)("a");\n',
	});
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(
		listPluginRefusal(result.output),
		[
			"src/call.ts:1 regex",
			"src/computed.ts:1 regex",
			"src/global.ts:1 regex",
			"src/wrapped.ts:1 regex",
		],
		result.output,
	);
});
