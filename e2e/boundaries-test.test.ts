import assert from "node:assert/strict";
import { test } from "node:test";
import { listPluginRefusal } from "./support/refusal.ts";
import { runStaticCheck } from "./support/repository.ts";

const moduleList = ["node:child_process", "node:fs", "node:fs/promises"];

const useModule = [
	'import { execFile } from "node:child_process";',
	'import { constants } from "node:fs";',
	'import { readFile } from "node:fs/promises";',
	"",
	'export const run = () => execFile("true", [], { timeout: 1000 });',
	"export const toolList = [constants, readFile];",
	"",
].join("\n");

const useType = [
	'import type { ChildProcess } from "node:child_process";',
	'import type { Stats } from "node:fs";',
	'import type { FileHandle } from "node:fs/promises";',
	"",
	"export type Tool = [ChildProcess, Stats, FileHandle];",
	"",
].join("\n");

const useFile = [
	'import { constants } from "node:fs";',
	'import { readFile } from "node:fs/promises";',
	"",
	"export const toolList = [constants, readFile];",
	"",
].join("\n");

const importPi = [
	'import { VERSION } from "@earendil-works/pi-coding-agent";',
	"",
	"export const versionList = [VERSION];",
	"",
].join("\n");

const listBoundary = async (textByFile: Record<string, string>) => {
	const result = await runStaticCheck(textByFile);
	assert.equal(result.status, 1, result.output);
	return listPluginRefusal(result.output).filter((refusal) =>
		refusal.endsWith(" boundaries"),
	);
};

const placeEach = (fileList: string[]) =>
	fileList
		.flatMap((file) =>
			moduleList.map((_, index) => `${file}:${index + 1} boundaries`),
		)
		.sort();

test("accepts node:fs in e2e/support/, and node:child_process in its folder process/", async () => {
	const result = await runStaticCheck({
		"e2e/support/file.ts": useFile,
		"e2e/support/process/use.ts": useModule,
		"e2e/support/process/type.ts": useType,
		"e2e/support/process/deep/use.ts": useModule,
	});
	assert.equal(result.status, 0, result.output);
});

test("edge: refuses each import and each import type in a test file of e2e/", async () => {
	const textByFile = {
		"e2e/use.test.ts": useModule,
		"e2e/type.test.ts": useType,
	};
	assert.deepEqual(
		await listBoundary(textByFile),
		placeEach(Object.keys(textByFile)),
	);
});

test("edge: refuses the modules in another file of e2e/ outside e2e/support/", async () => {
	const textByFile = {
		"e2e/helper.ts": useModule,
		"e2e/fixture/support/type.ts": useType,
	};
	assert.deepEqual(
		await listBoundary(textByFile),
		placeEach(Object.keys(textByFile)),
	);
});

test("edge: refuses pi in e2e/support/ and in a test file of e2e/", async () => {
	assert.deepEqual(
		await listBoundary({
			"e2e/support/pi.ts": importPi,
			"e2e/pi.test.ts": importPi,
		}),
		["e2e/pi.test.ts:1 boundaries", "e2e/support/pi.ts:1 boundaries"],
	);
});
