import assert from "node:assert/strict";
import { test } from "node:test";
import { listPluginRefusal } from "./support/refusal.ts";
import { runStaticCheck } from "./support/repository.ts";

const zod = 'import { z } from "zod";';

test("accepts a function that validates first, and one that is not exported", () => {
	const result = runStaticCheck({
		"src/valid.ts": [
			zod,
			"",
			"const text = z.string();",
			"const pair = z.object({ left: z.string(), right: z.string() });",
			"const tuple = z.array(z.string());",
			"",
			"const trust = (value: string) => value.length;",
			"",
			"export const first = (value: string) => trust(z.parse(text, value));",
			"",
			"export function second(value: unknown) {",
			"\tconst result = z.safeParse(text, value);",
			"\treturn [result, value];",
			"}",
			"",
			"export const third = (left: string, right: string) =>",
			"\tz.parse(pair, { left, right: right as string });",
			"",
			"export const fourth = (left: string, right: string) =>",
			"\tz.parse(z.object({ list: tuple }), { list: [left, right] });",
			"",
			"export const fifth = (value: string, other: typeof value) => [",
			"\tz.parse(text, value),",
			"\tz.parse(text, other),",
			"];",
			"",
			"export const lengthList = [trust].map((item) => item);",
			"",
			"export class Task {",
			"\t#name(value: string) {",
			"\t\treturn value;",
			"\t}",
			"\tprivate read(value: string) {",
			"\t\treturn this.#name(value);",
			"\t}",
			"\tprotected write(value: string) {",
			"\t\treturn this.read(value);",
			"\t}",
			"\trun(value: string) {",
			"\t\treturn this.write(z.parse(text, value));",
			"\t}",
			"}",
			"",
		].join("\n"),
		"src/namespace.ts": [
			'import * as z from "zod";',
			"",
			"export const run = (value: string) => z.parse(z.string(), value);",
			"",
		].join("\n"),
		"src/renamed.ts": [
			'import { z as schema } from "zod";',
			"",
			"export const run = (value: string) => schema.parse(schema.string(), value);",
			"",
		].join("\n"),
		"checks/outside.ts":
			"export const run = (value: string) => value.length;\n",
	});
	assert.equal(result.status, 0, result.output);
});

test("edge: refuses every kind of exported function that trusts a parameter", () => {
	const result = runStaticCheck({
		"src/arrow.ts": "export const run = (value: string) => value;\n",
		"src/declaration.ts": [
			"export function run(value: string) {",
			"\treturn value;",
			"}",
			"",
		].join("\n"),
		"src/expression.ts": [
			"export const run = function (value: string) {",
			"\treturn value;",
			"};",
			"",
		].join("\n"),
		"src/named.ts": [
			"const run = (value: string) => value;",
			"",
			"export { run as start };",
			"",
		].join("\n"),
		"src/default.ts": [
			"export default function (value: string) {",
			"\treturn value;",
			"}",
			"",
		].join("\n"),
		"src/default-arrow.ts": "export default (value: string) => value;\n",
		"src/default-name.ts": [
			"function run(value: string) {",
			"\treturn value;",
			"}",
			"",
			"export default run;",
			"",
		].join("\n"),
		"src/alias.ts": [
			"const run = (value: string) => value;",
			"",
			"export const start = run;",
			"",
		].join("\n"),
		"src/object.ts": [
			"export const task = {",
			"\trun(value: string) {",
			"\t\treturn value;",
			"\t},",
			"};",
			"",
		].join("\n"),
		"src/shorthand.ts": [
			"const run = (value: string) => value;",
			"",
			"export const task = Object.freeze({ run });",
			"",
		].join("\n"),
		"src/method.ts": [
			"class Task {",
			"\trun(value: string) {",
			"\t\treturn value;",
			"\t}",
			"}",
			"",
			"export const task = new Task();",
			"",
		].join("\n"),
		"src/member.ts": [
			"export class Task {",
			"\tid: string;",
			"\tconstructor(value: string) {",
			"\t\tthis.id = value;",
			"\t}",
			"\tstatic read = (value: string) => value;",
			"\tset name(value: string) {",
			"\t\tthis.id = value;",
			"\t}",
			"}",
			"",
		].join("\n"),
	});
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(
		listPluginRefusal(result.output).filter((refusal) =>
			refusal.endsWith("inputs"),
		),
		[
			"src/alias.ts:1 inputs",
			"src/arrow.ts:1 inputs",
			"src/declaration.ts:1 inputs",
			"src/default-arrow.ts:1 inputs",
			"src/default-name.ts:1 inputs",
			"src/default.ts:1 inputs",
			"src/expression.ts:1 inputs",
			"src/member.ts:3 inputs",
			"src/member.ts:6 inputs",
			"src/member.ts:7 inputs",
			"src/method.ts:2 inputs",
			"src/named.ts:1 inputs",
			"src/object.ts:2 inputs",
			"src/shorthand.ts:1 inputs",
		],
		result.output,
	);
});

test("edge: refuses a use before the validation", () => {
	const result = runStaticCheck({
		"src/use.ts": [
			zod,
			"",
			"const text = z.string();",
			"",
			"export const late = (value: string) => [value, z.parse(text, value)];",
			"export const member = (value: string) => z.parse(text, value.length);",
			"export const call = (value: string) => z.parse(text, String(value));",
			"export const spread = (value: string[]) => z.parse(text, [...value]);",
			"export const key = (value: string) => z.parse(text, { [value]: 1 });",
			"export const schema = (value: string) => z.parse(z.literal(value), value);",
			"export const option = (value: string) =>",
			"\tz.parse(text, 1, { path: [value] });",
			"export const method = (value: string) => text.parse(value);",
			"export const assigned = (value: string) => {",
			'\tvalue = "a";',
			"\treturn z.parse(text, value);",
			"};",
			"export const callback = (value: string) => {",
			"\tconst list = [1].map(() => value);",
			"\treturn [list, z.parse(text, value)];",
			"};",
			"export const shadow = (value: string) => {",
			"\tconst list = [text].map((value) => z.parse(text, value));",
			"\treturn [list, value];",
			"};",
			"export const pattern = ({ id }: Task) => z.parse(text, id);",
			"export const second = (first: string, last: string) => [",
			"\tz.parse(text, first),",
			"\tlast,",
			"];",
			"",
		].join("\n"),
		"src/local.ts": [
			"const z = { parse: (schema: string, value: string) => [schema, value] };",
			"",
			'export const run = (value: string) => z.parse("a", value);',
			"",
		].join("\n"),
		"src/foreign.ts": [
			'import { z } from "./local.ts";',
			"",
			'export const run = (value: string) => z.parse("a", value);',
			"",
		].join("\n"),
		"src/direct.ts": [
			'import { parse, string } from "zod";',
			"",
			"export const run = (value: string) => parse(string(), value);",
			"",
		].join("\n"),
	});
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(
		listPluginRefusal(result.output).filter((refusal) =>
			refusal.endsWith("inputs"),
		),
		[
			"src/direct.ts:3 inputs",
			"src/foreign.ts:3 inputs",
			"src/local.ts:3 inputs",
			...[10, 11, 13, 14, 18, 22, 26, 27, 5, 6, 7, 8, 9].map(
				(line) => `src/use.ts:${line} inputs`,
			),
		],
		result.output,
	);
});
