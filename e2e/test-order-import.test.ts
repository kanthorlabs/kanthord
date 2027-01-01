import assert from "node:assert/strict";
import { test } from "node:test";
import { listPluginRefusal } from "./support/refusal.ts";
import { runStaticCheck } from "./support/repository.ts";

const caseTest = [
	'import { test } from "node:test";',
	"",
	'test("reads", () => {});',
];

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

test("accepts a test file that imports a file of e2e/support/", async () => {
	const result = await runStaticCheck({
		"e2e/support/case.ts": "export const name = 1;\n",
		"e2e/support/deep.ts": 'import "./case.ts";\n',
		"e2e/store.test.ts": writeFile([
			...caseTest,
			"",
			'import "./support/deep.ts";',
		]),
	});
	assert.equal(result.status, 0, result.output);
});

test("edge: refuses every form of an import of a test file", async () => {
	const lineList = [
		'import "../store.test.ts";',
		'import { first } from "../store.test.ts";',
		'import type * as second from "../store.test.ts";',
		'export * from "../store.test.ts";',
		'export const third = import("../store.test.ts");',
		'export const fourth = require("../store.test.ts");',
		'export const fifth = process.getBuiltinModule("../store.test.ts");',
		'export type Sixth = typeof import("../store.test.ts");',
		'import seventh = require("../store.test.ts");',
	];
	assert.deepEqual(
		await listOrder({
			"e2e/support/case.ts": writeFile(lineList),
			"e2e/support/first.test.ts": writeFile([...lineList, ...caseTest]),
			"src/git/case.ts": writeFile(lineList),
		}),
		[
			...placeEach("e2e/support/case.ts", lineList),
			...placeEach("e2e/support/first.test.ts", lineList),
			...placeEach("src/git/case.ts", lineList),
		],
	);
});

test("edge: refuses the tests that a test file gets from other files", async () => {
	assert.deepEqual(
		await listOrder({
			"e2e/support/declare.ts": writeFile([
				'import { test } from "node:test";',
				"",
				"export const declare = () => {",
				'\ttest("a second happy case", () => {});',
				"};",
			]),
			"e2e/first.test.ts": writeFile([
				'import { test } from "node:test";',
				'import "./second.test.ts";',
				'import { declare } from "./support/declare.ts";',
				"",
				'test("happy case", () => {});',
				"declare();",
			]),
			"e2e/second.test.ts": writeFile(caseTest),
		}),
		["e2e/first.test.ts:2 test-order", "e2e/support/declare.ts:1 test-order"],
	);
});
