import assert from "node:assert/strict";
import { test } from "node:test";
import { listPluginRefusal } from "./support/refusal.ts";
import { runStaticCheck } from "./support/repository.ts";

const asynchronousText = [
	'import { readFile } from "node:fs/promises";',
	"",
	"export const toolList = [readFile];",
	"",
].join("\n");

const blockingFileText = [
	'import { readFileSync } from "node:fs";',
	"",
	"export const toolList = [readFileSync];",
	"",
].join("\n");

const blockingText = [
	'import { spawnSync } from "node:child_process";',
	"",
	"export const toolList = [spawnSync, Atomics.wait];",
	"",
].join("\n");

const refusedTextByName = {
	"named-file.ts": blockingFileText,
	"named-process.ts": [
		'import { spawnSync } from "node:child_process";',
		"",
		"export const toolList = [spawnSync];",
		"",
	].join("\n"),
	"default-file.ts": [
		'import fs from "node:fs";',
		"",
		"export const toolList = [fs];",
		"",
	].join("\n"),
	"wait.ts": "export const waiting = Atomics.wait;\n",
};

const folderList = [
	"checks",
	"checks/process",
	".agents/eval",
	".agents/skills/sample/scripts",
	"lib",
];

test("accepts asynchronous calls in checks, and blocking calls in e2e and the temporary runner", async () => {
	const result = await runStaticCheck({
		"checks/outside.ts": asynchronousText,
		"e2e/support/home.ts": blockingFileText,
		".agents/skills/kanthord/scripts/outside.ts": blockingText,
	});
	assert.equal(result.status, 0, result.output);
});

test("edge: refuses a blocking call in checks, .agents and lib", async () => {
	const caseList = folderList.flatMap((folder) =>
		Object.entries(refusedTextByName).map(([name, text]) => ({
			file: `${folder}/${name}`,
			text,
		})),
	);
	const result = await runStaticCheck(
		Object.fromEntries(caseList.map(({ file, text }) => [file, text])),
	);
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(
		listPluginRefusal(result.output).filter((refusal) =>
			refusal.endsWith(" blocking"),
		),
		caseList.map(({ file }) => `${file}:1 blocking`).sort(),
		result.output,
	);
});
