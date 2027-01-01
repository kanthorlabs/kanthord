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

const placeLoader = (file: string) => [
	`${file}:6 boundaries`,
	`${file}:8 boundaries`,
];

const placeForm = (file: string) =>
	[...placeEach(file, listForm("")), ...placeLoader(file)].sort();

const pi = "@earendil-works/pi-coding-agent";

const importPi = [
	`import type { ExtensionAPI } from "${pi}";`,
	`import { VERSION } from "${pi}";`,
	"",
	"export type Api = ExtensionAPI;",
	"export const versionList = [VERSION];",
	"",
].join("\n");

const importProcess = [
	'import { execFile } from "node:child_process";',
	"",
	"export const toolList = [execFile];",
	"",
].join("\n");

const importFile = [
	'import { constants } from "node:fs";',
	'import { readFile } from "node:fs/promises";',
	"",
	"export const toolList = [constants, readFile];",
	'export const later = import("node:fs/promises");',
	"",
].join("\n");

test("accepts each import of the table inside its folders", async () => {
	const result = await runStaticCheck({
		"src/harness/pi.ts": importPi,
		"src/harness/deep/pi.ts": importPi,
		"src/git/run.ts": importProcess,
		"src/platform/run.ts": importProcess,
		"src/sandbox/run.ts": importProcess,
		"src/store/file.ts": importFile,
		"src/config/file.ts": importFile,
		"src/other.ts": [
			'import { join } from "node:path";',
			'import { z } from "zod";',
			"",
			"export const toolList = [join, z];",
			"",
		].join("\n"),
		"checks/process/run.ts": importProcess,
		"checks/outside.ts": importFile,
	});
	assert.equal(result.status, 0, result.output);
});

test("edge: refuses inside its folders only the forms that name a loader", async () => {
	const textByFile = {
		"src/harness/pi.ts": `${listForm(pi).join("\n")}\n`,
		"src/git/run.ts": `${listForm("node:child_process").join("\n")}\n`,
		"src/store/file.ts": `${listForm("node:fs").join("\n")}\n`,
		"src/config/file.ts": `${listForm("fs/promises").join("\n")}\n`,
	};
	const result = await runStaticCheck(textByFile);
	assert.deepEqual(
		listPluginRefusal(result.output).filter((refusal) =>
			refusal.endsWith(" boundaries"),
		),
		Object.keys(textByFile).flatMap(placeLoader).sort(),
		result.output,
	);
});

test("edge: refuses every form of an import of pi outside src/harness/", async () => {
	const lineList = listForm(pi);
	assert.deepEqual(
		await listBoundary({ "src/store/pi.ts": `${lineList.join("\n")}\n` }),
		placeForm("src/store/pi.ts"),
	);
});

test("edge: refuses every form of node:child_process outside its folders", async () => {
	const lineList = listForm("node:child_process");
	assert.deepEqual(
		await listBoundary({ "src/harness/run.ts": `${lineList.join("\n")}\n` }),
		placeForm("src/harness/run.ts"),
	);
});

test("edge: refuses every form of node:fs outside its folders", async () => {
	const lineList = listForm("node:fs");
	assert.deepEqual(
		await listBoundary({ "src/git/file.ts": `${lineList.join("\n")}\n` }),
		placeForm("src/git/file.ts"),
	);
});

test("edge: treats a module with and without node: the same", async () => {
	const lineList = [
		'export * from "fs";',
		'export * from "fs/promises";',
		'export * from "node:fs/promises";',
		'export * from "child_process";',
		'export * from "@earendil-works/pi-ai";',
	];
	assert.deepEqual(
		await listBoundary({ "src/name.ts": `${lineList.join("\n")}\n` }),
		placeEach("src/name.ts", lineList),
	);
});

test("edge: refuses a file that only has the name of a folder", async () => {
	assert.deepEqual(
		await listBoundary({
			"src/harness.ts": `export * from "${pi}";\n`,
			"src/store.ts": 'export * from "node:fs";\n',
			"src/git-tool/run.ts": 'export * from "node:child_process";\n',
		}),
		[
			"src/git-tool/run.ts:1 boundaries",
			"src/harness.ts:1 boundaries",
			"src/store.ts:1 boundaries",
		],
	);
});

test("edge: refuses a name of a module that is not a plain string", async () => {
	const lineList = [
		'const name = "node:path";',
		"export const first = import(name);",
		"export const second = require(name);",
		"export const third = import(`node:path`);",
		'export const fourth = require("node:" + "path");',
		"export const fifth = require();",
		"export const sixth = process.getBuiltinModule(name);",
		'export const seventh = import("node:f\\u0073");',
	];
	assert.deepEqual(
		await listBoundary({ "src/plain.ts": `${lineList.join("\n")}\n` }),
		[
			...placeEach("src/plain.ts", lineList).slice(1),
			...[3, 5, 6, 7].map((line) => `src/plain.ts:${line} boundaries`),
		].sort(),
	);
});
