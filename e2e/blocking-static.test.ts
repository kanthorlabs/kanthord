import assert from "node:assert/strict";
import { test } from "node:test";
import { listPluginRefusal } from "./support/refusal.ts";
import { runStaticCheck } from "./support/repository.ts";

const helperList = [
	"e2e/support/repository.ts",
	"e2e/support/commit.ts",
	"e2e/support/pull-request-body.ts",
	"e2e/support/hook.ts",
];

const blockingLineList = [
	'import { readFileSync } from "node:fs";',
	'import { spawnSync } from "node:child_process";',
	'import fs from "node:fs";',
	"",
	"export const toolList = [readFileSync, spawnSync, fs];",
	"",
];

const blockingLine = [1, 2, 3];

test("accepts an asynchronous call in a helper of the tests of the checks", async () => {
	const result = await runStaticCheck({
		"e2e/support/repository.ts": [
			'import { readFile } from "node:fs/promises";',
			"",
			"export const toolList = [readFile];",
			"",
		].join("\n"),
	});
	assert.equal(result.status, 0, result.output);
});

test("edge: refuses a blocking call in a test file and in each helper of the checks", async () => {
	const fileList = ["e2e/read.test.ts", ...helperList];
	const result = await runStaticCheck(
		Object.fromEntries(
			fileList.map((file) => [file, blockingLineList.join("\n")]),
		),
	);
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(
		listPluginRefusal(result.output).filter((refusal) =>
			refusal.endsWith(" blocking"),
		),
		fileList
			.flatMap((file) => blockingLine.map((line) => `${file}:${line} blocking`))
			.sort(),
		result.output,
	);
});
