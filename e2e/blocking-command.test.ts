import assert from "node:assert/strict";
import { test } from "node:test";
import { listPluginRefusal } from "./support/refusal.ts";
import { runStaticCheck } from "./support/repository.ts";

const helperList = [
	"bind",
	"command",
	"execution",
	"home",
	"project-change",
	"project-store",
	"project-update",
	"project",
	"remote",
	"skill-script",
	"task-update",
	"task",
	"unbind",
].map((name) => `e2e/support/${name}.ts`);

const asynchronousText = [
	'import { readFile } from "node:fs/promises";',
	"",
	"export const toolList = [readFile];",
	"",
].join("\n");

const blockingText = [
	'import { readFileSync } from "node:fs";',
	'import { spawnSync } from "node:child_process";',
	'import fs from "node:fs";',
	"",
	"export const toolList = [readFileSync, spawnSync, fs];",
	"",
].join("\n");

const blockingLine = [1, 2, 3];

const writeEach = (text: string) =>
	Object.fromEntries(helperList.map((file) => [file, text]));

test("accepts an asynchronous call in each helper of the tests of the command", async () => {
	const result = await runStaticCheck(writeEach(asynchronousText));
	assert.equal(result.status, 0, result.output);
});

test("edge: refuses a blocking call in each helper of the tests of the command", async () => {
	const result = await runStaticCheck(writeEach(blockingText));
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(
		listPluginRefusal(result.output).filter((refusal) =>
			refusal.endsWith(" blocking"),
		),
		helperList
			.flatMap((file) => blockingLine.map((line) => `${file}:${line} blocking`))
			.sort(),
		result.output,
	);
});
