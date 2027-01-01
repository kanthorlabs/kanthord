import assert from "node:assert/strict";
import { test } from "node:test";
import { listPluginRefusal } from "./support/refusal.ts";
import { runStaticCheck } from "./support/repository.ts";

const writeText = (lineList: string[]) => `${lineList.join("\n")}\n`;

const listBoundary = async (textByFile: Record<string, string>) => {
	const result = await runStaticCheck(textByFile);
	return listPluginRefusal(result.output).filter((refusal) =>
		refusal.endsWith(" boundaries"),
	);
};

const placeEach = (file: string, lineList: string[]) =>
	lineList.map((_, index) => `${file}:${index + 1} boundaries`).sort();

const referenceList = [
	'export const first = new Function("return 1")();',
	'export const second = Function("return 1");',
	"export const third = Function;",
	"export const fourth = (value: object) => value instanceof Function;",
	"export const fifth = String(Function);",
	"export const sixth = { Function };",
	"export class Seventh extends Function {}",
	"export { Function as eighth };",
];

const memberList = [
	"export const first = globalThis.Function;",
	"export const second = global.Function;",
	'export const third = globalThis["Function"];',
	"export const fourth = globalThis[`Function`];",
	"globalThis.Function = Object;",
	'globalThis["Function"] = Object;',
];

const keyList = [
	"export const { Function: first } = globalThis;",
	'export const { "Function": second } = globalThis;',
	'export const { ["Function"]: third } = globalThis;',
	"export const { Function } = globalThis;",
	"({ Function: build } = globalThis);",
	"({ Function } = globalThis);",
	'({ ["Function"]: build } = globalThis);',
];

test("accepts Function in a type in src/ and in checks/", async () => {
	const text = writeText([
		"export const first = (value: Function) => value;",
		"export type Second = typeof Function;",
		"export type Third = typeof globalThis.Function;",
		"export interface Fourth extends Function {}",
		"export class Fifth implements Function {}",
		"export type Sixth = Array<Function>;",
		"export type Seventh = { Function: string };",
		'export const eighth = "Function";',
	]);
	assert.deepEqual(
		await listBoundary({ "checks/type.ts": text, "src/type.ts": text }),
		[],
	);
});

test("edge: refuses every use of Function in checks/", async () => {
	assert.deepEqual(
		await listBoundary({
			"checks/built.ts": writeText(referenceList),
			"checks/owned.ts": writeText(memberList),
			"checks/taken.ts": writeText(keyList),
		}),
		[
			...placeEach("checks/built.ts", referenceList),
			...placeEach("checks/owned.ts", memberList),
			...placeEach("checks/taken.ts", keyList),
		],
	);
});

test("edge: refuses Function as a reference", async () => {
	assert.deepEqual(
		await listBoundary({ "src/reference.ts": writeText(referenceList) }),
		placeEach("src/reference.ts", referenceList),
	);
});

test("edge: refuses Function as a member", async () => {
	assert.deepEqual(
		await listBoundary({ "src/member.ts": writeText(memberList) }),
		placeEach("src/member.ts", memberList),
	);
});

test("edge: refuses Function as a key of a destructuring", async () => {
	assert.deepEqual(
		await listBoundary({ "src/key.ts": writeText(keyList) }),
		placeEach("src/key.ts", keyList),
	);
});
