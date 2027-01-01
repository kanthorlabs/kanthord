import assert from "node:assert/strict";
import { test } from "node:test";
import { listPluginRefusal } from "./support/refusal.ts";
import { runStaticCheck } from "./support/repository.ts";

test("accepts three parameters with a named type, and more in a function passed to a call", async () => {
	const result = await runStaticCheck({
		"lib/sum.ts": [
			"export type Pair = { left: number; right: number };",
			"",
			"export type ScaleParams = { factor: number };",
			"",
			"const sum = (pair: Pair, extra: number, params: ScaleParams) =>",
			"\t(pair.left + pair.right + extra) * params.factor;",
			"",
			"export const total = sum({ left: 1, right: 2 }, 3, { factor: 4 });",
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

test("edge: refuses a fourth parameter in every kind of function and in a function type", async () => {
	const parameterList = "a: number, b: number, params: CParams, d: number";
	const result = await runStaticCheck({
		"lib/declaration.ts": `function run(${parameterList}) {}\n`,
		"lib/arrow.ts": `const run = (${parameterList}) => [a, b, params, d];\n`,
		"lib/method.ts": `const task = { run(${parameterList}) {} };\n`,
		"lib/constructor.ts": `export class Task {\n\tprivate constructor(${parameterList}) {}\n}\n`,
		"lib/type.ts": `type Run = (${parameterList}) => void;\n`,
		"lib/property.ts": `const task = Object.freeze({ run: (${parameterList}) => [a, b, params, d] });\n`,
	});
	assert.equal(result.status, 1, result.output);
	const placeList = [
		"lib/arrow.ts:1",
		"lib/constructor.ts:2",
		"lib/declaration.ts:1",
		"lib/method.ts:1",
		"lib/property.ts:1",
		"lib/type.ts:1",
	];
	assert.deepEqual(
		listPluginRefusal(result.output),
		placeList.flatMap((place) => [
			`${place} parameters`,
			`${place} parameters`,
		]),
		result.output,
	);
});

test("edge: refuses an object type that is not directly named", async () => {
	const result = await runStaticCheck({
		"lib/parameter.ts": "const read = (task: { id: string }) => task.id;\n",
		"lib/result.ts":
			'export const read = (): { id: string } => ({ id: "a" });\n',
		"lib/member.ts": "export type Task = {\n\towner: { id: string };\n};\n",
		"lib/list.ts": "export type TaskList = { id: string }[];\n",
		"lib/union.ts": "export type Task = { id: string } | undefined;\n",
		"lib/argument.ts": "export const taskList: Array<{ id: string }> = [];\n",
		"lib/callback.ts":
			'export const idList = ["a"].map((id: string): { id: string } => ({ id }));\n',
	});
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(
		listPluginRefusal(result.output),
		[
			"lib/argument.ts:1 parameters",
			"lib/callback.ts:1 parameters",
			"lib/list.ts:1 parameters",
			"lib/member.ts:2 parameters",
			"lib/parameter.ts:1 parameters",
			"lib/result.ts:1 parameters",
			"lib/union.ts:1 parameters",
		],
		result.output,
	);
});
