import assert from "node:assert/strict";
import { test } from "node:test";
import { listPluginRefusal } from "./support/refusal.ts";
import { runStaticCheck } from "./support/repository.ts";

const writeText = (lineList: string[]) => `${lineList.join("\n")}\n`;

const listBoundary = async (textByFile: Record<string, string>) => {
	const result = await runStaticCheck(textByFile);
	assert.equal(result.status, 1, result.output);
	return listPluginRefusal(result.output).filter((refusal) =>
		refusal.endsWith(" boundaries"),
	);
};

const placeEach = (file: string, lineList: string[]) =>
	lineList.map((_, index) => `${file}:${index + 1} boundaries`).sort();

const folderList = [
	".agents/eval",
	".agents/skills/planning-story/scripts",
	"checks",
	"e2e/support",
];

const writeEach = (name: string, lineList: string[]) =>
	Object.fromEntries(
		folderList.map((folder) => [`${folder}/${name}`, writeText(lineList)]),
	);

const placeFolder = (name: string, lineList: string[]) =>
	folderList.flatMap((folder) => placeEach(`${folder}/${name}`, lineList));

const listForm = (name: string) => [
	`import "${name}";`,
	`import type * as first from "${name}";`,
	`export * from "${name}";`,
	`export type * from "${name}";`,
	`export const second = import("${name}");`,
	`export type Third = typeof import("${name}");`,
	`import fourth = require("${name}");`,
];

test("accepts an import of node:path and a relative import outside src/", async () => {
	const text = writeText([
		'import { join } from "node:path";',
		'import { value } from "./near.ts";',
		"",
		"export const toolList = [join, value];",
		'export const later = import("node:path");',
		'export const other = import("./near.ts");',
	]);
	const result = await runStaticCheck(
		Object.fromEntries(
			folderList.flatMap((folder) => [
				[`${folder}/near.ts`, "export const value = 1;\n"],
				[`${folder}/reach.ts`, text],
			]),
		),
	);
	assert.equal(result.status, 0, result.output);
});

test("edge: refuses the name of a loader outside src/", async () => {
	const lineList = [
		"export const load = process.getBuiltinModule;",
		"export const second = require;",
		'export const third = "require";',
		'export const fourth = "getBuiltinModule";',
		'export type Fifth = "require";',
		'export type Sixth = NodeJS.Process["getBuiltinModule"];',
		"export type Seventh = typeof require;",
	];
	assert.deepEqual(
		await listBoundary(writeEach("name.ts", lineList)),
		placeFolder("name.ts", lineList),
	);
});

test("edge: refuses every form of node:module outside src/", async () => {
	assert.deepEqual(
		await listBoundary({
			...writeEach("prefixed.ts", listForm("node:module")),
			...writeEach("bare.ts", listForm("module")),
		}),
		[
			...placeFolder("prefixed.ts", listForm("")),
			...placeFolder("bare.ts", listForm("")),
		].sort(),
	);
});

test("edge: refuses Function as a reference outside src/", async () => {
	const lineList = [
		'export const first = new Function("return 1")();',
		"export const second = globalThis.Function;",
	];
	assert.deepEqual(
		await listBoundary(writeEach("built.ts", lineList)),
		placeFolder("built.ts", lineList),
	);
});

test("edge: refuses a name of a module that is not plain outside src/", async () => {
	const lineList = [
		'const name = "node:path";',
		"export const first = import(name);",
		"export const second = import(`node:path`);",
		'export const third = import("node:" + "path");',
	];
	assert.deepEqual(
		await listBoundary(writeEach("plain.ts", lineList)),
		folderList.flatMap((folder) =>
			[2, 3, 4].map((line) => `${folder}/plain.ts:${line} boundaries`),
		),
	);
});
