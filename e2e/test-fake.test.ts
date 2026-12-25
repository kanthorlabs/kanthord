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

const listFake = (textByFile: Record<string, string>) => {
	const result = runStaticCheck(textByFile);
	assert.equal(result.status, 1, result.output);
	return listPluginRefusal(result.output).filter((refusal) =>
		refusal.endsWith(" test-fake"),
	);
};

const placeEach = (file: string, lineList: string[]) =>
	lineList.map((_, index) => `${file}:${index + 1} test-fake`).sort();

test("accepts an import of e2e/support/ and of a package", () => {
	const result = runStaticCheck({
		"src/count.ts": "export const count = 1;\n",
		"e2e/support/case.ts": "export const name = 1;\n",
		"e2e/support/deep/case.ts": 'export * from "../case.ts";\n',
		"e2e/store.test.ts": writeFile([
			'import { join } from "node:path";',
			...caseTest,
			"",
			'export * from "../e2e/support/deep/case.ts";',
			'export { name } from "./support/case.ts";',
			"export const toolList = [join];",
		]),
		"checks/outside.ts": writeFile([
			'export { mock } from "node:test";',
			'export * from "../src/count.ts";',
		]),
	});
	assert.equal(result.status, 0, result.output);
});

test("edge: refuses every form of an import that leaves e2e/", () => {
	const lineList = [
		'import "../src/count.ts";',
		'import type * as first from "../src/count.ts";',
		'export * from "../src/count.ts";',
		'export const second = import("../src/count.ts");',
		'export const third = require("../checks/run.ts");',
		'export type Fourth = typeof import("../src/count.ts");',
		'export * from "./support/../../src/count.ts";',
		'export * from "/src/count.ts";',
		"export const fifth = import(String(1));",
	];
	assert.deepEqual(
		listFake({ "e2e/leaving.ts": writeFile(lineList) }),
		placeEach("e2e/leaving.ts", lineList),
	);
});

test("edge: refuses every form of a mock, in e2e/ and in a test", () => {
	const lineList = [
		'import { mock } from "node:test";',
		'import { mock as first } from "node:test";',
		'export { mock as second } from "node:test";',
		"export const third = (context: { mock: number }) => context.mock;",
		'export const fourth = (context: { mock: number }) => context["mock"];',
		"export const { mock: fifth } = { mock: 1 };",
		"export const sixth = ({ mock }: { mock: number }) => mock;",
	];
	assert.deepEqual(
		listFake({
			"e2e/support/case.ts": writeFile(lineList),
			"src/store.test.ts": writeFile(lineList),
		}),
		[
			...placeEach("e2e/support/case.ts", lineList),
			...placeEach("src/store.test.ts", lineList),
		],
	);
});
