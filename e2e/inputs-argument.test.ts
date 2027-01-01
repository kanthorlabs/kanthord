import assert from "node:assert/strict";
import { test } from "node:test";
import { listPluginRefusal } from "./support/refusal.ts";
import { runStaticCheck } from "./support/repository.ts";

const zod = 'import { z } from "zod";';

test("accepts a function that is an argument of a call, also in an export", async () => {
	const result = await runStaticCheck({
		"src/argument.ts": [
			zod,
			"",
			"const wrap = <T>(value: T) => value;",
			"",
			'export const refined = z.string().refine((value) => value !== "");',
			"",
			"export const doubleList = [1, 2].map((item) => item * 2);",
			"",
			"export const wrapped = wrap((value: unknown) => value);",
			"",
			"export default wrap({ run: (value: unknown) => value });",
			"",
			"export const frozen = Object.freeze((value: unknown) => {",
			"\tconst checked = z.parse(z.string(), value);",
			"\treturn checked;",
			"});",
			"",
		].join("\n"),
	});
	assert.equal(result.status, 0, result.output);
});

test("edge: judges an argument of Object.freeze like an exported function", async () => {
	const result = await runStaticCheck({
		"src/direct.ts":
			"export const run = Object.freeze((value: string) => value);\n",
		"src/member.ts": [
			"export const task = Object.freeze({",
			"\trun: (value: string) => value,",
			"});",
			"",
		].join("\n"),
	});
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(
		listPluginRefusal(result.output).filter((refusal) =>
			refusal.endsWith("inputs"),
		),
		["src/direct.ts:1 inputs", "src/member.ts:2 inputs"],
		result.output,
	);
});
