import assert from "node:assert/strict";
import { test } from "node:test";
import { listPluginRefusal } from "./support/refusal.ts";
import { runStaticCheck } from "./support/repository.ts";

const source = [
	'export const run = "a";',
	'export const stateList = ["open"] as const;',
	"export const size = () => 1;",
	"export class Store {}",
	"",
].join("\n");

test("accepts an imported value below keyof, in an index, in z.infer and in a derived type", async () => {
	const result = await runStaticCheck({
		"lib/run.ts": source,
		"lib/schema.ts": [
			'import { z } from "zod";',
			"",
			"export const schema = z.object({ name: z.string() });",
			"",
		].join("\n"),
		"lib/use.ts": [
			'import type { z } from "zod";',
			'import type { Store, size, stateList } from "./run.ts";',
			'import * as tool from "./run.ts";',
			'import type { schema } from "./schema.ts";',
			"",
			"const list = tool.stateList;",
			'const name = "a";',
			"",
			"export type State = (typeof stateList)[number];",
			"",
			"export type Other = (typeof list)[number];",
			"",
			"export type Member = (typeof tool.stateList)[number];",
			"",
			'export type Written = typeof import("./run.ts").stateList[number];',
			"",
			"export type Task = z.infer<typeof schema>;",
			"",
			"export type Key = keyof typeof tool;",
			"",
			"export type Result = ReturnType<typeof size>;",
			"",
			"export type Argument = Parameters<typeof size>;",
			"",
			"export type Built = ConstructorParameters<typeof tool.Store>;",
			"",
			"export type Made = InstanceType<typeof Store>;",
			"",
			'export type Read = ReturnType<typeof import("./run.ts").size>;',
			"",
			"export type Name = typeof name;",
			"",
			"const read = (state: State, task: z.infer<typeof schema>) => [state, task];",
			"",
			"type TextParams = { text: typeof name };",
			"",
			"const show = (",
			"\tstate: (typeof stateList)[number],",
			"\tkey: keyof typeof tool,",
			"\tparams: TextParams,",
			") => [state, key, params.text];",
			"",
			"const copy = (text = name) => text;",
			"",
			"export const resultList = [",
			'\tread("open", { name: "a" }),',
			'\tshow("open", "run", { text: "a" }),',
			"\tcopy(),",
			"];",
			"",
		].join("\n"),
	});
	assert.equal(result.status, 0, result.output);
});

test("edge: refuses each way to reach an imported value", async () => {
	const result = await runStaticCheck({
		"lib/run.ts": source,
		"lib/query.ts": [
			'import { run } from "./run.ts";',
			"",
			"const start = (handler: typeof run) => handler;",
			"",
		].join("\n"),
		"lib/namespace.ts": [
			'import * as tool from "./run.ts";',
			"",
			"const start = (handler: typeof tool.run) => handler;",
			"",
		].join("\n"),
		"lib/written.ts":
			'const start = (handler: typeof import("./run.ts").run) => handler;\n',
		"lib/again.ts": [
			'import { run } from "./run.ts";',
			"",
			"const again = run;",
			"",
			"const start = (handler: typeof again) => handler;",
			"",
		].join("\n"),
		"lib/fallback.ts": [
			'import { run } from "./run.ts";',
			"",
			"const start = (handler = run) => handler;",
			"",
		].join("\n"),
		"lib/member.ts": [
			'import * as tool from "./run.ts";',
			"",
			"const start = (handler = tool.run) => handler;",
			"",
		].join("\n"),
		"lib/property.ts": [
			'import { run } from "./run.ts";',
			"",
			"type Option = { done: typeof run };",
			"",
			'const start = (done: Option["done"]) => done;',
			"",
		].join("\n"),
		"lib/type-import.ts": [
			'import type { run } from "./run.ts";',
			"",
			"const start = (handler: typeof run) => handler;",
			"",
		].join("\n"),
		"lib/exported.ts": [
			'import { run } from "./run.ts";',
			"",
			"export type Handler = typeof run;",
			"",
		].join("\n"),
		"lib/infer.ts": [
			'import { run } from "./run.ts";',
			"",
			"declare namespace z {",
			"\ttype infer<Item> = Item;",
			"}",
			"",
			"export type Handler = z.infer<typeof run>;",
			"",
		].join("\n"),
		"lib/index.ts": [
			"type Option = { run: () => void };",
			"",
			'const start = (run: Option["run"]) => run;',
			"",
		].join("\n"),
		"lib/local.ts": [
			"const read = () => 1;",
			"",
			"const start = (done: typeof read) => done;",
			"",
		].join("\n"),
		"lib/local-index.ts": [
			"type Read = () => number;",
			"",
			"const readList: Read[] = [];",
			"",
			"const start = (done: (typeof readList)[number]) => done;",
			"",
		].join("\n"),
	});
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(
		listPluginRefusal(result.output).filter((refusal) =>
			refusal.endsWith("callbacks"),
		),
		[
			"lib/again.ts:5 callbacks",
			"lib/exported.ts:3 callbacks",
			"lib/fallback.ts:3 callbacks",
			"lib/index.ts:3 callbacks",
			"lib/infer.ts:7 callbacks",
			"lib/local-index.ts:5 callbacks",
			"lib/local.ts:3 callbacks",
			"lib/member.ts:3 callbacks",
			"lib/namespace.ts:3 callbacks",
			"lib/property.ts:5 callbacks",
			"lib/query.ts:3 callbacks",
			"lib/type-import.ts:3 callbacks",
			"lib/written.ts:1 callbacks",
		],
		result.output,
	);
});
