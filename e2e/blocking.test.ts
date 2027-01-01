import assert from "node:assert/strict";
import { builtinModules as moduleList } from "node:module";
import { test } from "node:test";
import { listPluginRefusal } from "./support/refusal.ts";
import { runStaticCheck } from "./support/repository.ts";

const passingList = ["child_process", "crypto", "fs", "sqlite", "zlib"];

const listBlocking = async (textByFile: Record<string, string>) => {
	const result = await runStaticCheck(textByFile);
	assert.equal(result.status, 1, result.output);
	return listPluginRefusal(result.output).filter((refusal) =>
		refusal.endsWith(" blocking"),
	);
};

const placeEach = (file: string, lineList: string[]) =>
	lineList.map((_, index) => `${file}:${index + 1} blocking`).sort();

test("accepts asynchronous calls in src, and blocking calls outside it", async () => {
	const result = await runStaticCheck({
		"src/store/file.ts": [
			'import "node:fs";',
			'import { promises, readFile } from "node:fs";',
			'import * as fsPromise from "node:fs/promises";',
			"",
			"export const toolList = [promises, readFile, fsPromise];",
			"",
		].join("\n"),
		"src/git/run.ts": [
			'import { execFile } from "node:child_process";',
			"",
			"export const toolList = [execFile];",
			"",
		].join("\n"),
		"src/other.ts": [
			'import { randomBytes } from "node:crypto";',
			'import os from "node:os";',
			'import { gzip } from "node:zlib";',
			"",
			"export const toolList = [randomBytes, gzip, os];",
			'export const later = import("node:path");',
			"export const waiting = Atomics.waitAsync;",
			"",
		].join("\n"),
		".agents/skills/kanthord/scripts/outside.ts": [
			'import fs, { readFileSync } from "node:fs";',
			'import { DatabaseSync } from "node:sqlite";',
			"",
			"export const toolList = [fs, readFileSync, DatabaseSync, Atomics.wait];",
			"",
		].join("\n"),
	});
	assert.equal(result.status, 0, result.output);
});

test("edge: refuses a name that ends with Sync, also DatabaseSync", async () => {
	const lineList = [
		'import { execFileSync } from "node:child_process";',
		'import { readFileSync as read } from "fs";',
		'import { "writeFileSync" as write } from "node:fs";',
		'import { DatabaseSync } from "node:sqlite";',
		'import type { gzipSync } from "zlib";',
		'import fs, { statSync } from "node:path";',
	];
	assert.deepEqual(
		await listBlocking({ "src/name.ts": `${lineList.join("\n")}\n` }),
		placeEach("src/name.ts", lineList),
	);
});

test("edge: refuses a default or * import and a re-export", async () => {
	const textByFile = Object.fromEntries(
		passingList.flatMap((name) => [
			[`src/${name}-default.ts`, `import tool from "node:${name}";\n`],
			[`src/${name}-star.ts`, `import * as tool from "${name}";\n`],
			[`src/${name}-again.ts`, `export * from "node:${name}";\n`],
		]),
	);
	assert.deepEqual(
		await listBlocking(textByFile),
		Object.keys(textByFile)
			.map((file) => `${file}:1 blocking`)
			.sort(),
	);
});

test("edge: refuses every other way to reach the whole module", async () => {
	const lineListByFile = {
		"src/whole.ts": [
			'import { default as first } from "node:fs";',
			'import second, { constants } from "node:crypto";',
			'import type * as third from "zlib";',
			'export { constants as fourth } from "node:fs";',
			'export type { Stats } from "fs";',
		],
		"src/reached.ts": [
			'export const fifth = import("node:child_process");',
			'export const sixth = require("sqlite");',
			'export const seventh = process.getBuiltinModule("node:fs");',
			'export const eighth = process["getBuiltinModule"]("crypto");',
			'export type Ninth = typeof import("node:fs");',
		],
	};
	const caseList = Object.entries(lineListByFile);
	assert.deepEqual(
		await listBlocking(
			Object.fromEntries(
				caseList.map(([file, lineList]) => [file, `${lineList.join("\n")}\n`]),
			),
		),
		caseList.flatMap(([file, lineList]) => placeEach(file, lineList)).sort(),
	);
});

test("edge: refuses Atomics.wait", async () => {
	const lineList = [
		"export const first = Atomics.wait;",
		"export const second = globalThis.Atomics.wait;",
		'export const third = Atomics["wait"];',
		"export const { wait } = Atomics;",
		"export const { wait: fourth } = globalThis.Atomics;",
	];
	assert.deepEqual(
		await listBlocking({ "src/wait.ts": `${lineList.join("\n")}\n` }),
		placeEach("src/wait.ts", lineList),
	);
});

test("edge: refuses a Sync name of every module of Node", async () => {
	const textByFile = Object.fromEntries(
		moduleList.map((name, index) => [
			`src/every-${index}.ts`,
			`export { runSync } from "${name}";\n`,
		]),
	);
	assert.deepEqual(
		[...new Set(await listBlocking(textByFile))],
		Object.keys(textByFile)
			.map((file) => `${file}:1 blocking`)
			.sort(),
	);
});
