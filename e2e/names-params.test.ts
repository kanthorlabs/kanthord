import assert from "node:assert/strict";
import { test } from "node:test";
import { listPluginRefusal } from "./support/refusal.ts";
import { runStaticCheck } from "./support/repository.ts";

test("accepts the word params wherever it stands in a name", async () => {
	const result = await runStaticCheck({
		"lib/params.ts": [
			'import { z } from "zod";',
			"",
			"export const upsertParamsSchema = z.object({ params: z.string() });",
			"",
			"export type UpsertParams = z.infer<typeof upsertParamsSchema>;",
			"",
			"export const read = (params: UpsertParams) => {",
			"\tconst checked = z.parse(upsertParamsSchema, params);",
			"\treturn checked.params;",
			"};",
			"",
		].join("\n"),
	});
	assert.equal(result.status, 0, result.output);
});

test("edge: refuses another plural word next to params", async () => {
	const result = await runStaticCheck({
		"lib/word.ts": [
			"export const itemsParams = 1;",
			"export const paramsFiles = 1;",
			"",
		].join("\n"),
	});
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(
		listPluginRefusal(result.output),
		["lib/word.ts:1 names", "lib/word.ts:2 names"],
		result.output,
	);
});
