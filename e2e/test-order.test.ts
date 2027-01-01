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

const placeEach = (textByFile: Record<string, string>, line: number) =>
	Object.keys(textByFile)
		.map((file) => `${file}:${line} test-order`)
		.sort();

test("accepts one happy case followed by edge cases", async () => {
	const result = await runStaticCheck({
		"e2e/store.test.ts": writeFile([
			'import type { TestContext } from "node:test";',
			'import { before, test } from "node:test";',
			"",
			"export type Context = TestContext;",
			"",
			"before(() => {});",
			"",
			happy,
			"",
			'test("edge: refuses", async () => {});',
			"",
			'await test("edge: waits", { concurrency: true }, function run() {});',
		]),
		"e2e/support/case.ts": "export const name = 1;\n",
	});
	assert.equal(result.status, 0, result.output);
});

test("edge: refuses a file without a test", async () => {
	const textByFile = {
		"e2e/empty.test.ts": "export const one = 1;\n",
		"e2e/unused.test.ts": writeFile([importTest]),
	};
	assert.deepEqual(await listOrder(textByFile), placeEach(textByFile, 1));
});

test("edge: refuses an edge case first and a second happy case", async () => {
	assert.deepEqual(
		await listOrder({
			"e2e/first.test.ts": writeFile([
				importTest,
				"",
				'test("edge: refuses", () => {});',
			]),
			"e2e/second.test.ts": writeFile([
				importTest,
				"",
				happy,
				'test("writes", () => {});',
			]),
		}),
		["e2e/first.test.ts:3 test-order", "e2e/second.test.ts:4 test-order"],
	);
});

test("edge: refuses a title that is not a plain string", async () => {
	const textByFile = Object.fromEntries(
		["`reads`", '"re" + "ads"', "title"].map((title, index) => [
			`e2e/title-${index}.test.ts`,
			writeFile([
				importTest,
				'const title = "reads";',
				`test(${title}, () => title);`,
			]),
		]),
	);
	assert.deepEqual(await listOrder(textByFile), placeEach(textByFile, 3));
});

test("edge: refuses a test that is not at the top level", async () => {
	const textByFile = Object.fromEntries(
		[
			'if (process.env.CI) test("edge: a", () => {});',
			'const add = () => test("edge: a", () => {});',
			'for (const name of ["a"]) test("edge: a", () => name);',
			'export const run = test("edge: a", () => {});',
		].map((line, index) => [
			`e2e/deep-${index}.test.ts`,
			writeFile([importTest, happy, line]),
		]),
	);
	assert.deepEqual(await listOrder(textByFile), placeEach(textByFile, 3));
});

test("edge: refuses every form that hides a test", async () => {
	const lineList = [
		'import { describe } from "node:test";',
		'import { it } from "node:test";',
		'import { suite } from "node:test";',
		'import { skip } from "node:test";',
		'import { only } from "node:test";',
		'import { todo } from "node:test";',
		'import first from "node:test";',
		'import * as second from "node:test";',
		'import { default as third } from "node:test";',
		'import { test as fourth } from "node:test";',
		'export * from "node:test";',
		'export const fifth = import("node:test");',
		"export const sixth = test;",
		'test.skip("edge: a", () => {});',
		'test["only"]("edge: a", () => {});',
		'test.todo("edge: a");',
		'test("edge: a", (context) => context.skip());',
		'test("edge: a", (context) => context.todo());',
		'test("edge: a", (context) => context.test("b", () => {}));',
		'test("edge: a", ({ skip }) => skip());',
		'test("edge: a", { skip: true }, () => {});',
		'test("edge: a", { "only": true }, () => {});',
		'test("edge: a", { todo: "later" }, () => {});',
		'test("edge: a", { expectFailure: true }, () => {});',
		'test("edge: a", { ...process.env }, () => {});',
		'test("edge: a", process.env, () => {});',
		'test("edge: a", process.exit);',
		'test("edge: a");',
	];
	const textByFile = Object.fromEntries(
		lineList.map((line, index) => [
			`e2e/hidden-${index}.test.ts`,
			writeFile([importTest, happy, line]),
		]),
	);
	assert.deepEqual(
		[...new Set(await listOrder(textByFile))],
		placeEach(textByFile, 3),
	);
});

test("edge: looks at a test outside e2e/, and at no other file", async () => {
	assert.deepEqual(
		await listOrder({
			"src/store.test.ts": "export const one = 1;\n",
			"src/store.ts": "export const one = 1;\n",
			"e2e/support/case.ts": "export const one = 1;\n",
		}),
		["src/store.test.ts:1 test-order"],
	);
});
