import assert from "node:assert/strict";
import { test } from "node:test";
import { listPluginRefusal } from "./support/refusal.ts";
import { runStaticCheck } from "./support/repository.ts";

const listBoundary = async (textByFile: Record<string, string>) => {
	const result = await runStaticCheck(textByFile);
	assert.equal(result.status, 1, result.output);
	return listPluginRefusal(result.output).filter((refusal) =>
		refusal.endsWith(" boundaries"),
	);
};

const placeEach = (file: string, lineList: string[]) =>
	lineList.map((_, index) => `${file}:${index + 1} boundaries`).sort();

const writeText = (lineList: string[]) => `${lineList.join("\n")}\n`;

const hiddenText = writeText([
	'import { createRequire } from "node:module";',
	'import { getBuiltinModule as find } from "node:process";',
	"",
	"const load = createRequire(import.meta.url);",
	'export const first = load("node:fs");',
	'export const second = find("node:fs");',
	"const builtin = process.getBuiltinModule;",
	'export const third = builtin("node:child_process");',
	'export const fourth = process.getBuiltinModule.call(process, "node:fs");',
]);

test("accepts a module that an import loads, in src/ and outside it", async () => {
	const result = await runStaticCheck({
		"src/store/file.ts": writeText([
			'import { readFile } from "node:fs/promises";',
			"",
			"export const toolList = [readFile];",
			'export const later = import("node:path");',
		]),
		"checks/outside.ts": writeText([
			'import { join } from "node:path";',
			"",
			"export const toolList = [join];",
			'export const later = import("node:path");',
		]),
	});
	assert.equal(result.status, 0, result.output);
});

test("edge: refuses each line that hides the module of a loader", async () => {
	const fileList = ["checks/outside.ts", "src/store/file.ts"];
	assert.deepEqual(
		await listBoundary(
			Object.fromEntries(fileList.map((file) => [file, hiddenText])),
		),
		fileList.flatMap((file) =>
			[1, 2, 7, 9].map((line) => `${file}:${line} boundaries`),
		),
	);
});

const listForm = (name: string) => [
	`import "${name}";`,
	`import type * as first from "${name}";`,
	`export * from "${name}";`,
	`export type * from "${name}";`,
	`export const second = import("${name}");`,
	`export const third = require("${name}");`,
	`export type Fourth = typeof import("${name}");`,
	`export const fifth = process.getBuiltinModule("${name}");`,
];

test("edge: refuses every form of node:module in every folder", async () => {
	const nameByFile = Object.fromEntries(
		[
			"src",
			"src/config",
			"src/git",
			"src/harness",
			"src/platform",
			"src/sandbox",
			"src/store",
		].flatMap((folder) => [
			[`${folder}/prefixed.ts`, "node:module"],
			[`${folder}/bare.ts`, "module"],
		]),
	);
	const fileList = Object.keys(nameByFile);
	const textByFile = Object.fromEntries(
		fileList.map((file) => [file, writeText(listForm(nameByFile[file] ?? ""))]),
	);
	assert.deepEqual(
		await listBoundary(textByFile),
		fileList
			.flatMap((file) => [
				...placeEach(file, listForm("")),
				`${file}:6 boundaries`,
				`${file}:8 boundaries`,
			])
			.sort(),
	);
});

test("edge: refuses require and getBuiltinModule that are not the function of a call", async () => {
	const bindingList = [
		"export const first = require;",
		"export const second = process.getBuiltinModule;",
		'export const third = process["getBuiltinModule"];',
		"export const { getBuiltinModule } = process;",
		"export const { getBuiltinModule: find } = process;",
		'export const { "getBuiltinModule": quoted } = process;',
		'export const { ["getBuiltinModule"]: computed } = process;',
		'import { getBuiltinModule as other } from "node:process";',
		'export { getBuiltinModule as again } from "node:process";',
		"export const twelfth = { require };",
		"export type Fourteenth = typeof require;",
	];
	const useList = [
		'export const fourth = process.getBuiltinModule.call(process, "x");',
		'export const fifth = process.getBuiltinModule.apply(process, ["x"]);',
		"export const sixth = process.getBuiltinModule.bind(process);",
		'export const seventh = require.call(null, "x");',
		'export const eighth = require.apply(null, ["x"]);',
		"export const ninth = require.bind(null);",
		"export const tenth = String(require);",
		"export const eleventh = String(process.getBuiltinModule);",
		'export const thirteenth = new process.getBuiltinModule("x");',
	];
	assert.deepEqual(
		await listBoundary({
			"src/binding.ts": writeText(bindingList),
			"src/use.ts": writeText(useList),
		}),
		[
			...placeEach("src/binding.ts", bindingList),
			...placeEach("src/use.ts", useList),
		].sort(),
	);
});

test("edge: refuses a direct call for its name and for its module", async () => {
	const lineList = [
		'export const first = require("node:fs");',
		'export const second = process.getBuiltinModule("node:fs");',
		'export const third = process["getBuiltinModule"]("node:fs");',
	];
	assert.deepEqual(
		await listBoundary({ "src/name.ts": writeText(lineList) }),
		[
			...placeEach("src/name.ts", lineList),
			...placeEach("src/name.ts", lineList),
		].sort(),
	);
});
