import assert from "node:assert/strict";
import { test } from "node:test";
import { listPluginRefusal } from "./support/refusal.ts";
import { runStaticCheck } from "./support/repository.ts";

const trustingText = "export const run = (value: string) => value.length;\n";

const validatingText = [
	'import { z } from "zod";',
	"",
	"export const run = (value: string) => {",
	"\tconst checked = z.parse(z.string(), value);",
	"\treturn checked.length;",
	"};",
	"",
].join("\n");

const fileList = [
	"e2e/outside.ts",
	"e2e/support/outside.ts",
	"e2e/support/process/outside.ts",
];

const writeEach = (text: string) =>
	Object.fromEntries(fileList.map((file) => [file, text]));

test("accepts a function that validates first in e2e/ and in e2e/support/", async () => {
	const result = await runStaticCheck(writeEach(validatingText));
	assert.equal(result.status, 0, result.output);
});

test("edge: refuses an unvalidated parameter in e2e/ and in e2e/support/", async () => {
	const result = await runStaticCheck(writeEach(trustingText));
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(
		listPluginRefusal(result.output).filter((refusal) =>
			refusal.endsWith(" inputs"),
		),
		fileList.map((file) => `${file}:1 inputs`),
		result.output,
	);
});
