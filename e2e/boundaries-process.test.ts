import assert from "node:assert/strict";
import { test } from "node:test";
import { listPluginRefusal } from "./support/refusal.ts";
import { runStaticCheck } from "./support/repository.ts";

const importProcess = [
	'import { execFile } from "node:child_process";',
	"",
	"export const toolList = [execFile];",
	"",
].join("\n");

const writeEach = (fileList: string[]) =>
	Object.fromEntries(fileList.map((file) => [file, importProcess]));

test("accepts node:child_process in the folders that start a program", async () => {
	const result = await runStaticCheck(
		writeEach([
			"checks/process/outside.ts",
			".agents/eval/outside.ts",
			".agents/skills/sample/scripts/outside.ts",
		]),
	);
	assert.equal(result.status, 0, result.output);
});

test("edge: refuses node:child_process in every other folder", async () => {
	const fileList = [
		".agents/skills/sample/eval/outside.ts",
		"checks/outside.ts",
		"lib/count.ts",
		"outside.ts",
		"src/store/outside.ts",
	];
	const result = await runStaticCheck(writeEach(fileList));
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(
		listPluginRefusal(result.output),
		fileList.map((file) => `${file}:1 boundaries`),
		result.output,
	);
});
