import assert from "node:assert/strict";
import { test } from "node:test";
import { listPluginRefusal } from "./support/refusal.ts";
import { runStaticCheck } from "./support/repository.ts";

test("accepts singular, collection and field names, and a key that is not of a schema", async () => {
	const result = await runStaticCheck({
		"lib/name.ts": [
			'import { parseArgs, types } from "node:util";',
			'import { z } from "zod";',
			"",
			"export const { values: valueByName } = parseArgs({",
			"\toptions: { tags: { type: 'string' } },".replaceAll("'", '"'),
			"});",
			"",
			"export type Task<Item> = {",
			"\ttaskList: Item[];",
			"\tkeySet: Set<string>;",
			"\tstateByName: Map<string, string>;",
			"\tkey_results: string[];",
			"\tbindings: string;",
			"\tdependencies: string;",
			"\tlabels: string;",
			"\tlimits: string;",
			"};",
			"",
			"export const task = z.object({ task_list: z.array(z.string()) });",
			"",
			"export const plain = { items: 1, meta: { files: 2 } };",
			"",
			"export const statusAlias = (address: string, analysis: string) => {",
			"\tconst checkedAddress = z.parse(z.string(), address);",
			"\tconst checkedAnalysis = z.parse(z.string(), analysis);",
			"\treturn [checkedAddress, checkedAnalysis, types.isDate(plain.items)];",
			"};",
			"",
			"export class HTTPSCanvas {",
			"\t#isNews = true;",
			"\treadMs() {",
			"\t\treturn this.#isNews;",
			"\t}",
			"}",
			"",
		].join("\n"),
	});
	assert.equal(result.status, 0, result.output);
});

test("edge: refuses a plural word in every kind of declared name", async () => {
	const result = await runStaticCheck({
		"lib/variable.ts": "export const items = [];\n",
		"lib/destructured.ts":
			'import { parseArgs } from "node:util";\n\nexport const { values } = parseArgs();\n',
		"lib/renamed.ts":
			'export { join } from "node:path";\nimport { join as paths } from "node:path";\n',
		"lib/default.ts": 'import items from "./variable.ts";\n',
		"lib/parameter.ts": "const read = (files: string) => files;\n",
		"lib/function.ts": "export function listRuns() {}\n",
		"lib/class.ts": "export class Items {}\n",
		"lib/type.ts": "export type Options = string;\n",
		"lib/interface.ts": "export interface Errors {}\n",
		"lib/type-parameter.ts": "export type List<Items> = Items[];\n",
		"lib/type-member.ts": "export type Task = {\n\towners: string;\n};\n",
		"lib/type-method.ts": "type Task = {\n\treads(): string;\n};\n",
		"lib/tuple.ts": "export type Pair = [values: string];\n",
		"lib/class-member.ts": "export class Task {\n\tsteps = 1;\n}\n",
		"lib/private.ts": "export class Task {\n\t#runs() {}\n}\n",
		"lib/script.js": "export const args = [];\n",
	});
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(
		listPluginRefusal(result.output).filter((refusal) =>
			refusal.endsWith(" names"),
		),
		[
			"lib/class-member.ts:2 names",
			"lib/class.ts:1 names",
			"lib/default.ts:1 names",
			"lib/destructured.ts:3 names",
			"lib/function.ts:1 names",
			"lib/interface.ts:1 names",
			"lib/parameter.ts:1 names",
			"lib/private.ts:2 names",
			"lib/renamed.ts:2 names",
			"lib/script.js:1 names",
			"lib/tuple.ts:1 names",
			"lib/type-member.ts:2 names",
			"lib/type-method.ts:2 names",
			"lib/type-parameter.ts:1 names",
			"lib/type.ts:1 names",
			"lib/variable.ts:1 names",
		],
		result.output,
	);
});

test("edge: finds a plural word inside a name, also an irregular one", async () => {
	const result = await runStaticCheck({
		"lib/word.ts": [
			"export const filesIn = 1;",
			"export const HTTPItems = 1;",
			"export const HTTPSServers = 1;",
			"export const task_ids = 1;",
			"export const item2Names = 1;",
			"export const taskIDs = 1;",
			"export const resultsFiles = 1;",
			"export const children = 1;",
			"export const peopleByName = 1;",
			"export const mediaList = 1;",
			"",
		].join("\n"),
	});
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(
		listPluginRefusal(result.output),
		[1, 10, 2, 3, 4, 5, 6, 7, 8, 9].map((line) => `lib/word.ts:${line} names`),
		result.output,
	);
});

test("edge: refuses a plural key of a schema", async () => {
	const result = await runStaticCheck({
		"lib/schema.ts": [
			'import { z } from "zod";',
			"",
			"const items = 1;",
			"export const first = z.object({ items: z.string() });",
			'export const second = z.strictObject({ "task-files": z.string() });',
			"export const third = z.looseObject({ items });",
			"export const fourth = first.extend({ owners: z.string() });",
			"export const fifth = first.safeExtend({ runs() {} });",
			"",
		].join("\n"),
	});
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(
		listPluginRefusal(result.output),
		[3, 4, 5, 6, 7, 8].map((line) => `lib/schema.ts:${line} names`),
		result.output,
	);
});

test("edge: skips the temporary runner", async () => {
	const result = await runStaticCheck({
		".agents/skills/kanthord/scripts/run.ts": "export const items = 1;\n",
		".agents/skills/sample/scripts/run.ts": "export const items = 1;\n",
	});
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(
		listPluginRefusal(result.output),
		[".agents/skills/sample/scripts/run.ts:1 names"],
		result.output,
	);
});
