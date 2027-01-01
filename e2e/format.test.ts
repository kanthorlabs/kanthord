import assert from "node:assert/strict";
import { test } from "node:test";
import { runStaticCheck } from "./support/repository.ts";

test("accepts formatted code that breaks no lint rule", async () => {
	const result = await runStaticCheck({
		"lib/count.ts": [
			'import { z } from "zod";',
			"",
			"export const isOne = (count: number) => {",
			"\tconst checked = z.parse(z.number(), count);",
			"\treturn checked === 1;",
			"};",
			"",
		].join("\n"),
	});
	assert.equal(result.status, 0, result.output);
});

test("edge: refuses unformatted code and names the file, the line and the check", async () => {
	const result = await runStaticCheck({
		"src/count.ts": "export const one = 1;\nexport const two   =   2;\n",
	});
	assert.equal(result.status, 1, result.output);
	assert.ok(result.output.includes("src/count.ts format"), result.output);
	const removedLineList = result.output
		.split("\n")
		.map((line) => line.split("│").map((part) => part.trim()))
		.filter(([, change]) => change?.startsWith("-"))
		.map(([number]) => number);
	assert.deepEqual(removedLineList, ["2"], result.output);
});

test("edge: refuses code that breaks a recommended lint rule", async () => {
	const result = await runStaticCheck({
		"src/count.ts": [
			"export const isOne = (count: number) => {",
			"\treturn count == 1;",
			"};",
			"",
		].join("\n"),
	});
	assert.equal(result.status, 1, result.output);
	assert.ok(
		result.output.includes("src/count.ts:2:15 lint/suspicious/noDoubleEquals"),
		result.output,
	);
});

test("edge: refuses a recommended lint rule that Biome only reports as information", async () => {
	const result = await runStaticCheck({
		"src/label.ts": [
			"export const label = (name: string) => {",
			'\treturn "task " + name;',
			"};",
			"",
		].join("\n"),
	});
	assert.equal(result.status, 1, result.output);
	assert.ok(
		result.output.includes("src/label.ts:2:9 lint/style/useTemplate"),
		result.output,
	);
});
