import assert from "node:assert/strict";
import { test } from "node:test";
import { listPluginRefusal } from "./support/refusal.ts";
import { runStaticCheck } from "./support/repository.ts";

test("accepts three parameters with a named type, and more in a function passed to a call", () => {
	const result = runStaticCheck({
		"src/sum.ts": [
			"export type Pair = { left: number; right: number };",
			"",
			"export const sum = (pair: Pair, extra: number, factor: number) =>",
			"\t(pair.left + pair.right + extra) * factor;",
			"",
			"export const totalList = [1].map(",
			"\t(item, index, list, extra?: number) =>",
			"\t\titem + index + list.length + (extra ?? 0),",
			");",
			"",
		].join("\n"),
	});
	assert.equal(result.status, 0, result.output);
});

test("edge: refuses a fourth parameter in every kind of function and in a function type", () => {
	const parameterList = "a: number, b: number, c: number, d: number";
	const result = runStaticCheck({
		"src/declaration.ts": `export function run(${parameterList}) {}\n`,
		"src/arrow.ts": `export const run = (${parameterList}) => [a, b, c, d];\n`,
		"src/method.ts": `export const task = { run(${parameterList}) {} };\n`,
		"src/constructor.ts": `export class Task {\n\tconstructor(${parameterList}) {}\n}\n`,
		"src/type.ts": `export type Run = (${parameterList}) => void;\n`,
		"src/property.ts": `export const task = Object.freeze({ run: (${parameterList}) => [a, b, c, d] });\n`,
	});
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(
		listPluginRefusal(result.output),
		[
			"src/arrow.ts:1 parameters",
			"src/constructor.ts:2 parameters",
			"src/declaration.ts:1 parameters",
			"src/method.ts:1 parameters",
			"src/property.ts:1 parameters",
			"src/type.ts:1 parameters",
		],
		result.output,
	);
});

test("edge: refuses an object type that is not directly named", () => {
	const result = runStaticCheck({
		"src/parameter.ts":
			"export const read = (task: { id: string }) => task.id;\n",
		"src/result.ts":
			'export const read = (): { id: string } => ({ id: "a" });\n',
		"src/member.ts": "export type Task = {\n\towner: { id: string };\n};\n",
		"src/list.ts": "export type TaskList = { id: string }[];\n",
		"src/union.ts": "export type Task = { id: string } | undefined;\n",
		"src/argument.ts": "export const taskList: Array<{ id: string }> = [];\n",
		"src/callback.ts":
			'export const idList = ["a"].map((id: string): { id: string } => ({ id }));\n',
	});
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(
		listPluginRefusal(result.output),
		[
			"src/argument.ts:1 parameters",
			"src/callback.ts:1 parameters",
			"src/list.ts:1 parameters",
			"src/member.ts:2 parameters",
			"src/parameter.ts:1 parameters",
			"src/result.ts:1 parameters",
			"src/union.ts:1 parameters",
		],
		result.output,
	);
});
