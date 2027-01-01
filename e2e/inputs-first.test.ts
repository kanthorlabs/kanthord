import assert from "node:assert/strict";
import { test } from "node:test";
import { listPluginRefusal } from "./support/refusal.ts";
import { runStaticCheck } from "./support/repository.ts";

const zod = 'import { z } from "zod";';

const writeFunction = (parameterText: string, lineList: string[]) =>
	[
		zod,
		"",
		`export const run = (${parameterText}) => {`,
		...lineList.map((line) => `\t${line}`),
		"};",
		"",
	].join("\n");

const validation = "const checked = z.parse(z.string(), value);";

test("accepts a function that starts with one validation for each parameter", async () => {
	const result = await runStaticCheck({
		"src/valid.ts": [
			zod,
			"",
			"const text = z.string();",
			"",
			"const trust = (value: string) => value.length;",
			"",
			"export const single = (value: unknown) => {",
			"\tconst checked = z.parse(text, value);",
			"\treturn trust(checked);",
			"};",
			"",
			"export function order(left: unknown, right: unknown) {",
			"\tconst last = z.safeParse(text, right);",
			"\tconst first = z.parse(text, left);",
			"\treturn [first, last];",
			"}",
			"",
			"export const unused = (value: unknown) => {",
			"\tconst _value = z.parse(text, value);",
			"};",
			"",
			"export const rest = (...list: unknown[]) => {",
			"\tconst checked = z.parse(z.array(text), list);",
			"\treturn checked;",
			"};",
			"",
			"export const name = (value: unknown) => {",
			"\tconst checked = z.parse(z.object({ value: text }), value);",
			"\tconst other = [text].map((value) => value);",
			"\treturn { value: checked.value, other };",
			"};",
			"",
			"export function isText(value: unknown): value is string {",
			"\tconst result = z.safeParse(text, value);",
			"\treturn result.success;",
			"}",
			"",
			"export function assertText(value: unknown): asserts value {",
			"\tconst _checked = z.parse(text, value);",
			"}",
			"",
			"export const typed = (value: unknown) => {",
			"\tconst checked = z.parse(text, value);",
			"\tconst other: typeof value = checked;",
			"\treturn other;",
			"};",
			"",
			"export class Task {",
			'\tid = "";',
			"\tconstructor(id: unknown) {",
			"\t\tconst checked = z.parse(text, id);",
			"\t\tthis.id = checked;",
			"\t}",
			"\tset title(value: unknown) {",
			"\t\tconst checked = z.parse(text, value);",
			"\t\tthis.id = checked;",
			"\t}",
			"\trun(this: Task, value: unknown) {",
			"\t\tconst checked = z.parse(text, value);",
			"\t\treturn [this.id, checked];",
			"\t}",
			"}",
			"",
		].join("\n"),
	});
	assert.equal(result.status, 0, result.output);
});

test("edge: refuses a function that can use a value that nothing validated", async () => {
	const value = "value: unknown";
	const textByFile = {
		"src/branch.ts": writeFunction(`${value}, flag: unknown`, [
			"if (z.parse(z.boolean(), flag)) {",
			"\treturn z.parse(z.string(), value);",
			"}",
			"return value;",
		]),
		"src/later.ts": writeFunction(value, [
			"const list = [];",
			validation,
			"return [list, checked];",
		]),
		"src/between.ts": writeFunction(`${value}, other: unknown`, [
			validation,
			"const list = [checked];",
			"const last = z.parse(z.string(), other);",
			"return [list, last];",
		]),
		"src/dropped.ts": writeFunction(value, [
			"z.safeParse(z.string(), value);",
			"return value;",
		]),
		"src/second.ts": writeFunction(value, [
			validation,
			"return [checked, value];",
		]),
		"src/twice.ts": writeFunction(value, [
			validation,
			"const again = z.parse(z.string(), value);",
			"return [checked, again];",
		]),
		"src/assigned.ts": writeFunction(value, [
			validation,
			'value = "a";',
			"return checked;",
		]),
		"src/closure.ts": writeFunction(value, [
			validation,
			"return [checked, () => value];",
		]),
		"src/shorthand.ts": writeFunction(value, [
			validation,
			"return { checked, value };",
		]),
		"src/schema.ts": writeFunction(value, [
			"const checked = z.parse(z.literal(value), value);",
			"return checked;",
		]),
		"src/fallback.ts": writeFunction(`${value}, other = value`, [
			validation,
			"const last = z.parse(z.string(), other);",
			"return [checked, last];",
		]),
		"src/unused.ts": writeFunction(value, ["return 1;"]),
		"src/mutable.ts": writeFunction(value, [
			"let checked = z.parse(z.string(), value);",
			"return checked;",
		]),
		"src/joined.ts": writeFunction(value, [
			"const checked = z.parse(z.string(), value), other = 1;",
			"return [checked, other];",
		]),
		"src/annotated.ts": writeFunction(value, [
			"const checked: string = z.parse(z.string(), value);",
			"return checked;",
		]),
		"src/wrapped.ts": writeFunction(value, [
			"const checked = String(z.parse(z.string(), value));",
			"return checked;",
		]),
		"src/member.ts": writeFunction(value, [
			"const checked = z.parse(z.string(), [value]);",
			"return checked;",
		]),
		"src/option.ts": writeFunction(value, [
			"const checked = z.parse(z.string(), value, { reportInput: true });",
			"return checked;",
		]),
		"src/spread.ts": writeFunction(value, [
			"const checked = z.parse(...[], value);",
			"return checked;",
		]),
		"src/method.ts": writeFunction(value, [
			"const checked = z.string().parse(value);",
			"return checked;",
		]),
		"src/pattern.ts": writeFunction("{ id }: Task", [
			"const checked = z.parse(z.string(), id);",
			"return checked;",
		]),
		"src/expression.ts": [
			zod,
			"",
			"export const run = (value: unknown) => z.parse(z.string(), value);",
			"",
		].join("\n"),
	};
	const result = await runStaticCheck(textByFile);
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(
		listPluginRefusal(result.output).filter((refusal) =>
			refusal.endsWith("inputs"),
		),
		[...Object.keys(textByFile), "src/branch.ts"]
			.map((file) => `${file}:3 inputs`)
			.sort(),
		result.output,
	);
});
