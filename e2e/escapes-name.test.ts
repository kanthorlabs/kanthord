import assert from "node:assert/strict";
import { test } from "node:test";
import { listPluginRefusal } from "./support/refusal.ts";
import { runStaticCheck } from "./support/repository.ts";

const writeSourceExport = (e: string) => [
	`export { basenam${e} as lastName } from "node:path";`,
	`export { pathToFileURL as folderNam${e} } from "node:url";`,
];

const writeValue = (e: string, exportList: string[]) => [
	`import * as pathHelp${e}r from "node:path";`,
	`import { fil${e}URLToPath as moveTo } from "node:url";`,
	`import { insp${e}ct as show } from "node:util";`,
	"",
	...exportList,
	`export const valu${e} = [moveTo, show];`,
	`export const copy = valu${e};`,
	`export const mark = pathHelper.d${e}limiter;`,
	`export const size = { siz${e}Value: 1 };`,
	`export const held = { valu${e} };`,
	"class Counter {",
	`\t#count${e}r = 0;`,
	`\tr${e}ad() {`,
	`\t\treturn this.#count${e}r;`,
	"\t}",
	"}",
	`export const total = new Count${e}r().read();`,
	"",
];

const writeType = (e: string) => [
	`export type Shap${e}<Element> = { list: Element[] };`,
	`export type Other<El${e}ment> = Element[];`,
	`export type Third = Shap${e}<string>;`,
	`export interface Entr${e}Record {`,
	`\tw${e}ight: number;`,
	"}",
	`export declare enum Level {`,
	`\tz${e}ro,`,
	"}",
	`export declare namespace Sh${e}lf {}`,
	`function measur${e}(depth: number) {`,
	"\treturn depth;",
	"}",
	`export const deep = [1].map((d${e}pth) => measure(depth));`,
	"",
];

const lineListByFile = new Map([
	["name", [1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 13, 14, 15, 18]],
	["type", [1, 2, 3, 4, 5, 8, 10, 11, 14]],
]);

const caseTest =
	'import { test } from "node:test";\n\ntest("reads", () => {});\n';

const writeCase = (letter: string, exportList: string[]) => {
	const textByName = new Map([
		["name", writeValue(letter, exportList).join("\n")],
		["type", writeType(letter).join("\n")],
	]);
	return Object.fromEntries(
		[...textByName].flatMap(([name, text]) => [
			[`checks/${name}.ts`, text],
			[`e2e/${name}.test.ts`, `${text}\n${caseTest}`],
			[`src/${name}.ts`, text],
		]),
	);
};

const listRefused = () =>
	[...lineListByFile]
		.flatMap(([name, lineList]) =>
			[`checks/${name}.ts`, `e2e/${name}.test.ts`, `src/${name}.ts`].flatMap(
				(file) => lineList.map((line) => `${file}:${line} escapes`),
			),
		)
		.sort();

const listEscape = (output: string) =>
	listPluginRefusal(output).filter((refusal) => refusal.endsWith(" escapes"));

test("accepts a name that is written with its letters", async () => {
	const result = await runStaticCheck(
		writeCase("e", ["export { mark as lastName, size as folderName };"]),
	);
	assert.equal(result.status, 0, result.output);
});

test("edge: refuses an escape in each place where a name is written", async () => {
	for (const letter of ["\\u0065", "\\u{65}"]) {
		const result = await runStaticCheck(
			writeCase(letter, writeSourceExport(letter)),
		);
		assert.equal(result.status, 1, result.output);
		assert.deepEqual(listEscape(result.output), listRefused(), result.output);
	}
});

test("edge: refuses each name that hid a module, an expression or a timer", async () => {
	const result = await runStaticCheck({
		"src/require.ts": 'export const first = requir\\u0065("node:fs");\n',
		"src/builtin.ts":
			'export const second = process.getBuiltinModul\\u{65}("node:fs");\n',
		"src/function.ts":
			"export const third = new Functio\\u006e('return 1')();\n",
		"src/regex.ts": 'export const sixth = new RegEx\\u0070("a+");\n',
		"src/script.cts": 'const first = requir\\u0065("node:fs");\n',
		"src/module.mjs": 'export const first = requir\\u0065("node:fs");\n',
		"src/type.d.ts": "export declare const valu\\u0065: number;\n",
		"e2e/timer.test.ts": `${caseTest}setTimeou\\u0074(() => {}, 1);\n`,
	});
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(
		listEscape(result.output),
		[
			"e2e/timer.test.ts:4 escapes",
			"src/builtin.ts:1 escapes",
			"src/function.ts:1 escapes",
			"src/module.mjs:1 escapes",
			"src/regex.ts:1 escapes",
			"src/require.ts:1 escapes",
			"src/script.cts:1 escapes",
			"src/type.d.ts:1 escapes",
		],
		result.output,
	);
});

test("edge: judges a label, which other checks refuse without an escape", async () => {
	for (const [letter, lineList] of new Map([
		["e", []],
		["\\u0065", [1, 2]],
		["\\u{65}", [1, 2]],
	])) {
		const result = await runStaticCheck({
			"src/label.ts": `scanLo${letter}p: for (;;) {\n\tbreak scanLo${letter}p;\n}\n`,
		});
		assert.deepEqual(
			listEscape(result.output),
			lineList.map((line) => `src/label.ts:${line} escapes`),
			result.output,
		);
	}
});

test("edge: skips the temporary runner", async () => {
	const text = "export const valu\\u0065 = 1;\n";
	const result = await runStaticCheck({
		".agents/skills/kanthord/scripts/run.ts": text,
		".agents/skills/sample/scripts/run.ts": text,
	});
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(
		listPluginRefusal(result.output),
		[".agents/skills/sample/scripts/run.ts:1 escapes"],
		result.output,
	);
});
