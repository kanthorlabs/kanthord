import assert from "node:assert/strict";
import { test } from "node:test";
import { listPluginRefusal } from "./support/refusal.ts";
import { runStaticCheck } from "./support/repository.ts";

test("accepts a function that is passed to a call, also to new", async () => {
	const result = await runStaticCheck({
		"lib/count.ts": [
			"export const double = (list: number[]) => list.map((item) => item * 2);",
			"",
			"export const wait = () => new Promise((done) => queueMicrotask(() => done(1)));",
			"",
			"export class Count {",
			"\tread() {",
			"\t\treturn double([1]).filter(function isPositive(item) {",
			"\t\t\treturn item > 0;",
			"\t\t});",
			"\t}",
			"}",
			"",
			"export const counter = {",
			"\tread() {",
			"\t\treturn 1;",
			"\t},",
			"};",
			"",
		].join("\n"),
	});
	assert.equal(result.status, 0, result.output);
});

test("edge: refuses a function that is declared inside a function", async () => {
	const result = await runStaticCheck({
		"lib/arrow.ts": [
			"export const run = () => {",
			"\tconst read = () => 1;",
			"\treturn read();",
			"};",
			"",
		].join("\n"),
		"lib/declaration.ts": [
			"export function run() {",
			"\tfunction read() {",
			"\t\treturn 1;",
			"\t}",
			"\treturn read();",
			"}",
			"",
		].join("\n"),
		"lib/returned.ts": "export const run = () => () => 1;\n",
		"lib/method.ts": [
			"export const run = () => ({",
			"\tread() {",
			"\t\treturn 1;",
			"\t},",
			"});",
			"",
		].join("\n"),
		"lib/class.ts": [
			"export const run = () =>",
			"\tclass {",
			"\t\tread() {",
			"\t\t\treturn 1;",
			"\t\t}",
			"\t};",
			"",
		].join("\n"),
		"lib/property.ts":
			"export const list = [1].map((item) => [{ read: () => item }]);\n",
		"lib/callback.ts": [
			"export const list = [1].map((item) => {",
			"\tconst read = function () {",
			"\t\treturn item;",
			"\t};",
			"\treturn read();",
			"});",
			"",
		].join("\n"),
	});
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(
		listPluginRefusal(result.output),
		[
			"lib/arrow.ts:2 nesting",
			"lib/callback.ts:2 nesting",
			"lib/class.ts:3 nesting",
			"lib/declaration.ts:2 nesting",
			"lib/method.ts:2 nesting",
			"lib/property.ts:1 nesting",
			"lib/returned.ts:1 nesting",
		],
		result.output,
	);
});
