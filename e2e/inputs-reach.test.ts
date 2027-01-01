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

const refusedList = [
	".agents/eval/outside.ts",
	".agents/skills/sample/scripts/outside.ts",
	"checks/outside.ts",
	"checks/process/outside.ts",
	"lib/outside.ts",
];

test("accepts a function that validates first in checks/, and one that trusts in checks/plugin/", async () => {
	const result = await runStaticCheck({
		"checks/outside.ts": validatingText,
		"checks/plugin/outside.ts": trustingText,
		".agents/skills/kanthord/scripts/outside.ts": trustingText,
	});
	assert.equal(result.status, 0, result.output);
});

test("edge: refuses an unvalidated parameter in checks/, .agents/ and lib/", async () => {
	const result = await runStaticCheck(
		Object.fromEntries(refusedList.map((file) => [file, trustingText])),
	);
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(
		listPluginRefusal(result.output).filter((refusal) =>
			refusal.endsWith(" inputs"),
		),
		refusedList.map((file) => `${file}:1 inputs`),
		result.output,
	);
});
