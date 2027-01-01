import assert from "node:assert/strict";
import { test } from "node:test";
import { listPluginRefusal } from "./support/refusal.ts";
import { runStaticCheck } from "./support/repository.ts";

test("accepts params as the last parameter, and any third parameter of a function passed to a call", async () => {
	const result = await runStaticCheck({
		"lib/params.ts": [
			"export type UpsertParams = { id: string };",
			"export type AgentParams<Item> = { item: Item };",
			"",
			"const third = (first: string, second: string, params: UpsertParams) => [",
			"\tfirst,",
			"\tsecond,",
			"\tparams,",
			"];",
			"",
			"const second = (first: string, params: UpsertParams) => [first, params];",
			"",
			"const only = (params: UpsertParams) => params;",
			"",
			"const generic = (params: AgentParams<string>) => params;",
			"",
			"function read(this: Date, a: string, b: string, params: UpsertParams) {",
			"\treturn [this, a, b, params];",
			"}",
			"",
			"export const totalList = [1].map(",
			"\t(item, index, list) => item + index + list.length,",
			");",
			"",
			"export const nameList = [1].map((params) => params);",
			"",
			"export const resultList = [",
			'\tthird("a", "b", { id: "c" }),',
			'\tsecond("a", { id: "b" }),',
			'\tonly({ id: "a" }),',
			'\tgeneric({ item: "a" }),',
			'\tread.call(new Date(), "a", "b", { id: "c" }),',
			"];",
			"",
		].join("\n"),
	});
	assert.equal(result.status, 0, result.output);
});

test("edge: refuses a third parameter with another name in every kind of function", async () => {
	const parameterList = "a: string, b: string, c: string";
	const result = await runStaticCheck({
		"lib/declaration.ts": `function run(${parameterList}) {}\n`,
		"lib/arrow.ts": `const run = (${parameterList}) => [a, b, c];\n`,
		"lib/method.ts": `const task = { run(${parameterList}) {} };\n`,
		"lib/class-method.ts": `export class Task {\n\tprivate run(${parameterList}) {}\n}\n`,
		"lib/constructor.ts": `export class Task {\n\tprivate constructor(${parameterList}) {}\n}\n`,
		"lib/type.ts": `type Run = (${parameterList}) => void;\n`,
		"lib/interface.ts": `export interface Task {\n\trun(${parameterList}): void;\n}\n`,
		"lib/rest.ts": `const run = (a: string, b: string, ...c: string[]) => [a, b, c];\n`,
		"lib/pattern.ts": `const run = (a: string, b: string, { c }: CParams) => [a, b, c];\n`,
		"lib/this.ts": `function run(this: Date, ${parameterList}) {}\n`,
	});
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(
		listPluginRefusal(result.output),
		[
			"lib/arrow.ts:1 parameters",
			"lib/class-method.ts:2 parameters",
			"lib/constructor.ts:2 parameters",
			"lib/declaration.ts:1 parameters",
			"lib/interface.ts:2 parameters",
			"lib/method.ts:1 parameters",
			"lib/pattern.ts:1 parameters",
			"lib/rest.ts:1 parameters",
			"lib/this.ts:1 parameters",
			"lib/type.ts:1 parameters",
		],
		result.output,
	);
});

test("edge: refuses params before another parameter", async () => {
	const parameterList = "params: RunParams, name: string";
	const result = await runStaticCheck({
		"lib/declaration.ts": `function run(${parameterList}) {}\n`,
		"lib/type.ts": `type Run = (${parameterList}) => void;\n`,
		"lib/interface.ts": `export interface Task {\n\trun(${parameterList}): void;\n}\n`,
		"lib/property.ts": `export class Task {\n\tprivate constructor(private params: RunParams, name: string) {}\n}\n`,
	});
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(
		listPluginRefusal(result.output),
		[
			"lib/declaration.ts:1 parameters",
			"lib/interface.ts:2 parameters",
			"lib/property.ts:2 parameters",
			"lib/type.ts:1 parameters",
		],
		result.output,
	);
});

test("edge: refuses params whose type is not one name that ends with Params", async () => {
	const result = await runStaticCheck({
		"lib/untyped.ts": "const run = (params) => params;\n",
		"lib/bare.ts": "const run = params => params;\n",
		"lib/string.ts": "const run = (params: string) => params;\n",
		"lib/option.ts": "const run = (params: Option) => params;\n",
		"lib/list.ts": "const run = (params: UpsertParams[]) => params;\n",
		"lib/partial.ts":
			"const run = (params: Partial<UpsertParams>) => params;\n",
		"lib/union.ts":
			"const run = (params: UpsertParams | undefined) => params;\n",
		"lib/qualified.ts": "const run = (params: store.UpsertParams) => params;\n",
		"lib/setter.ts":
			"export class Task {\n\tprivate set value(params: string) {}\n}\n",
		"lib/type.ts": "type Run = (params: string) => void;\n",
		"lib/interface.ts":
			"export interface Task {\n\trun(params: string): void;\n}\n",
	});
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(
		listPluginRefusal(result.output),
		[
			"lib/bare.ts:1 parameters",
			"lib/interface.ts:2 parameters",
			"lib/list.ts:1 parameters",
			"lib/option.ts:1 parameters",
			"lib/partial.ts:1 parameters",
			"lib/qualified.ts:1 parameters",
			"lib/setter.ts:2 parameters",
			"lib/string.ts:1 parameters",
			"lib/type.ts:1 parameters",
			"lib/untyped.ts:1 parameters",
			"lib/union.ts:1 parameters",
		].sort(),
		result.output,
	);
});
