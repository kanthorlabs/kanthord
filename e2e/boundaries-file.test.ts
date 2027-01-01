import assert from "node:assert/strict";
import { test } from "node:test";
import { listPluginRefusal } from "./support/refusal.ts";
import { runStaticCheck } from "./support/repository.ts";

const importFile = [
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

const writeEach = (fileList: string[]) =>
	Object.fromEntries(fileList.map((file) => [file, importFile]));

test("accepts node:fs and pi in the folders of their rows", async () => {
	const result = await runStaticCheck({
		...writeEach([
			"checks/outside.ts",
			".agents/eval/outside.ts",
			".agents/skills/sample/scripts/outside.ts",
		]),
		"src/harness/pi.ts": importPi,
	});
	assert.equal(result.status, 0, result.output);
});

test("edge: refuses node:fs and node:fs/promises in every other folder", async () => {
	const fileList = [
		".agents/skills/sample/eval/outside.ts",
		"lib/count.ts",
		"outside.ts",
		"src/git/outside.ts",
	];
	const result = await runStaticCheck(writeEach(fileList));
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(
		listPluginRefusal(result.output),
		fileList.flatMap((file) => [
			`${file}:1 boundaries`,
			`${file}:2 boundaries`,
		]),
		result.output,
	);
});

test("edge: refuses pi outside src/harness/", async () => {
	const fileList = ["checks/outside.ts", "lib/count.ts", "outside.ts"];
	const result = await runStaticCheck(
		Object.fromEntries(fileList.map((file) => [file, importPi])),
	);
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(
		listPluginRefusal(result.output),
		fileList.map((file) => `${file}:1 boundaries`),
		result.output,
	);
});
