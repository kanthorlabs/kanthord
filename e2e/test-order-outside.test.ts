import assert from "node:assert/strict";
import { test } from "node:test";
import { listPluginRefusal } from "./support/refusal.ts";
import { runStaticCheck } from "./support/repository.ts";

const importTest = 'import { test } from "node:test";';

const happy = 'test("reads", () => {});';

const writeFile = (lineList: string[]) => `${lineList.join("\n")}\n`;

const listOrder = async (textByFile: Record<string, string>) => {
	const result = await runStaticCheck(textByFile);
	assert.equal(result.status, 1, result.output);
	return listPluginRefusal(result.output).filter((refusal) =>
		refusal.endsWith(" test-order"),
	);
};

const placeEach = (file: string, lineList: string[]) =>
	lineList.map((_, index) => `${file}:${index + 1} test-order`).sort();

test("accepts a test file that imports test of node:test by its name", async () => {
	const result = await runStaticCheck({
		"e2e/store.test.ts": writeFile([importTest, "", happy]),
		"e2e/support/case.ts": writeFile(['import "node:test/reporters";']),
		".agents/skills/kanthord/scripts/run.ts": writeFile([
			'import "node:test";',
		]),
	});
	assert.equal(result.status, 0, result.output);
});

test("edge: refuses every form of node:test in a file that is not a test file", async () => {
	const lineList = [
		importTest,
		'import type { TestContext } from "node:test";',
		'import "node:test";',
		'export * from "node:test";',
		'export { test as first } from "node:test";',
		'export const second = import("node:test");',
		'export const third = require("node:test");',
		'export const fourth = process.getBuiltinModule("node:test");',
		'export type Fifth = typeof import("node:test");',
		'import sixth = require("node:test");',
	];
	assert.deepEqual(
		await listOrder({
			"e2e/support/declare.ts": writeFile(lineList),
			"src/declare.ts": writeFile(lineList),
		}),
		[
			...placeEach("e2e/support/declare.ts", lineList),
			...placeEach("src/declare.ts", lineList),
		],
	);
});

test("edge: refuses node:test in every kind of code file", async () => {
	const fileList = [
		"checks/declare.cjs",
		"checks/declare.cts",
		"checks/declare.js",
		"checks/declare.mjs",
		"checks/declare.mts",
		"e2e/declare.test.js",
	];
	const lineList = ['export const first = import("node:test");'];
	assert.deepEqual(
		await listOrder(
			Object.fromEntries(fileList.map((file) => [file, writeFile(lineList)])),
		),
		fileList.flatMap((file) => placeEach(file, lineList)),
	);
});
