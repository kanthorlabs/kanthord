import assert from "node:assert/strict";
import { test } from "node:test";
import { listPluginRefusal } from "./support/refusal.ts";
import { runStaticCheck } from "./support/repository.ts";

test("accepts a function that is passed to a call, and a parameter of data", () => {
	const result = runStaticCheck({
		"lib/data.ts": [
			'import { test } from "node:test";',
			"",
			"export type Run = () => number;",
			"",
			"export type Task = { name: string; child: Task[] };",
			"",
			"export type Reader = { read: Run };",
			"",
			"export const read: Run = () => 1;",
			"",
			"export const double = (list: number[]) => list.map((item) => item * 2);",
			"",
			"export const wait = () => new Promise((done) => queueMicrotask(() => done(1)));",
			"",
			"export const name = (task: Task, key: keyof Reader, count = double([1])) => [",
			"\ttask.name,",
			"\tkey,",
			"\tcount,",
			"];",
			"",
			"export const show = (count: ReturnType<typeof read>) => count;",
			"",
			'test("reads", () => {',
			"\tread();",
			"});",
			"",
		].join("\n"),
	});
	assert.equal(result.status, 0, result.output);
});

test("edge: refuses a parameter whose type is a function", () => {
	const result = runStaticCheck({
		"lib/written.ts": "export const run = (done: () => void) => done();\n",
		"lib/named.ts": [
			"type Done = () => void;",
			"",
			"export const run = (done?: Done) => done?.();",
			"",
		].join("\n"),
		"lib/global.ts": "export const run = (done: Function) => done;\n",
		"lib/list.ts":
			"export const run = (doneList: (() => void)[]) => doneList;\n",
		"lib/rest.ts":
			"export const run = (...doneList: (() => void)[]) => doneList;\n",
		"lib/union.ts":
			"export const run = (done: (() => void) | string) => done;\n",
		"lib/argument.ts":
			"export const run = (doneByName: Map<string, () => void>) => doneByName;\n",
		"lib/generic.ts":
			"export const run = <Done extends () => void>(done: Done) => done();\n",
		"lib/query.ts": [
			"const read = () => 1;",
			"",
			"export const run = (done: typeof read) => done();",
			"",
		].join("\n"),
		"lib/fallback.ts": "export const run = (done = () => 1) => done();\n",
		"lib/reference.ts": [
			"const read = () => 1;",
			"",
			"export const run = (done = read) => done();",
			"",
		].join("\n"),
		"lib/signature.ts": "export type Run = (done: () => void) => void;\n",
		"lib/passed.ts":
			"export const list = [1].map((item, index, all, done?: () => void) => done);\n",
		"e2e/written.ts": "export const run = (done: () => void) => done();\n",
		".agents/skills/kanthord/scripts/run.ts":
			"export const run = (done: () => void) => done();\n",
	});
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(
		listPluginRefusal(result.output).filter((refusal) =>
			refusal.endsWith("callbacks"),
		),
		[
			"e2e/written.ts:1 callbacks",
			"lib/argument.ts:1 callbacks",
			"lib/fallback.ts:1 callbacks",
			"lib/generic.ts:1 callbacks",
			"lib/global.ts:1 callbacks",
			"lib/list.ts:1 callbacks",
			"lib/named.ts:3 callbacks",
			"lib/passed.ts:1 callbacks",
			"lib/query.ts:3 callbacks",
			"lib/reference.ts:3 callbacks",
			"lib/rest.ts:1 callbacks",
			"lib/signature.ts:1 callbacks",
			"lib/union.ts:1 callbacks",
			"lib/written.ts:1 callbacks",
		],
		result.output,
	);
});

test("edge: refuses a function type in a property of a parameter type", () => {
	const result = runStaticCheck({
		"lib/property.ts": [
			"type Option = { done: () => void };",
			"",
			"export const run = (option: Option) => option.done();",
			"",
		].join("\n"),
		"lib/method.ts": [
			"type Option = { done(): void };",
			"",
			"export const run = (option: Option) => option.done();",
			"",
		].join("\n"),
		"lib/call.ts": [
			"type Option = { (): void };",
			"",
			"export const run = (option: Option) => option();",
			"",
		].join("\n"),
		"lib/nested.ts": [
			"type Done = () => void;",
			"type Inner = { done: Done };",
			"type Option = { inner: Inner[] };",
			"",
			"export const run = (option: Option) => option.inner;",
			"",
		].join("\n"),
		"lib/interface.ts": [
			"interface Base {",
			"\tdone: () => void;",
			"}",
			"",
			"interface Option extends Base {",
			"\tname: string;",
			"}",
			"",
			"export const run = (option: Option) => option.name;",
			"",
		].join("\n"),
		"lib/class.ts": [
			"class Option {",
			"\tdone: () => void = () => {};",
			"}",
			"",
			"export const run = (option: Option) => option.done();",
			"",
		].join("\n"),
		"lib/inline.ts":
			"export const run = (option: { done: () => void }) => option.done();\n",
	});
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(
		listPluginRefusal(result.output).filter((refusal) =>
			refusal.endsWith("callbacks"),
		),
		[
			"lib/call.ts:3 callbacks",
			"lib/class.ts:5 callbacks",
			"lib/inline.ts:1 callbacks",
			"lib/interface.ts:9 callbacks",
			"lib/method.ts:3 callbacks",
			"lib/nested.ts:5 callbacks",
			"lib/property.ts:3 callbacks",
		],
		result.output,
	);
});
