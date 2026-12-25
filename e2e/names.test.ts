import assert from "node:assert/strict";
import { test } from "node:test";
import { listPluginRefusal } from "./support/refusal.ts";
import { runStaticCheck } from "./support/repository.ts";

test("accepts singular, collection and field names, and a key that is not of a schema", () => {
	const result = runStaticCheck({
		"src/name.ts": [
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
			"export const statusAlias = (address: string, analysis: string) => [",
			"\taddress,",
			"\tanalysis,",
			"\ttypes.isDate(plain.items),",
			"];",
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

test("edge: refuses a plural word in every kind of declared name", () => {
	const result = runStaticCheck({
		"src/variable.ts": "export const tasks = [];\n",
		"src/destructured.ts":
			'import { parseArgs } from "node:util";\n\nexport const { values } = parseArgs();\n',
		"src/renamed.ts":
			'export { join } from "node:path";\nimport { join as paths } from "node:path";\n',
		"src/default.ts": 'import items from "./variable.ts";\n',
		"src/parameter.ts": "export const read = (files: string) => files;\n",
		"src/function.ts": "export function listRuns() {}\n",
		"src/class.ts": "export class Tasks {}\n",
		"src/type.ts": "export type Options = string;\n",
		"src/interface.ts": "export interface Errors {}\n",
		"src/type-parameter.ts": "export type List<Items> = Items[];\n",
		"src/type-member.ts": "export type Task = {\n\towners: string;\n};\n",
		"src/type-method.ts": "export type Task = {\n\treads(): string;\n};\n",
		"src/tuple.ts": "export type Pair = [values: string];\n",
		"src/class-member.ts": "export class Task {\n\tsteps = 1;\n}\n",
		"src/private.ts": "export class Task {\n\t#runs() {}\n}\n",
		"src/script.js": "export const args = [];\n",
	});
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(
		listPluginRefusal(result.output),
		[
			"src/class-member.ts:2 names",
			"src/class.ts:1 names",
			"src/default.ts:1 names",
			"src/destructured.ts:3 names",
			"src/function.ts:1 names",
			"src/interface.ts:1 names",
			"src/parameter.ts:1 names",
			"src/private.ts:2 names",
			"src/renamed.ts:2 names",
			"src/script.js:1 names",
			"src/tuple.ts:1 names",
			"src/type-member.ts:2 names",
			"src/type-method.ts:2 names",
			"src/type-parameter.ts:1 names",
			"src/type.ts:1 names",
			"src/variable.ts:1 names",
		],
		result.output,
	);
});

test("edge: finds a plural word inside a name, also an irregular one", () => {
	const result = runStaticCheck({
		"src/word.ts": [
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
		[1, 10, 2, 3, 4, 5, 6, 7, 8, 9].map((line) => `src/word.ts:${line} names`),
		result.output,
	);
});

test("edge: refuses a plural key of a schema", () => {
	const result = runStaticCheck({
		"src/schema.ts": [
			'import { z } from "zod";',
			"",
			"const items = 1;",
			"export const first = z.object({ tasks: z.string() });",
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
		[3, 4, 5, 6, 7, 8].map((line) => `src/schema.ts:${line} names`),
		result.output,
	);
});

test("edge: skips the temporary runner", () => {
	const result = runStaticCheck({
		".agents/skills/kanthord/scripts/run.ts": "export const tasks = 1;\n",
		".agents/skills/sample/scripts/run.ts": "export const tasks = 1;\n",
	});
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(
		listPluginRefusal(result.output),
		[".agents/skills/sample/scripts/run.ts:1 names"],
		result.output,
	);
});
