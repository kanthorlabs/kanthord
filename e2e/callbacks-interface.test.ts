import assert from "node:assert/strict";
import { test } from "node:test";
import { listPluginRefusal } from "./support/refusal.ts";
import { runStaticCheck } from "./support/repository.ts";

const method = "\tlist(kind: string): Promise<string[]>;";

test("accepts an interface with a method, as an export and as the type of a parameter", async () => {
	const result = await runStaticCheck({
		"lib/store.ts": ["export interface Store {", method, "}", ""].join("\n"),
		"lib/use.ts": [
			'import { z } from "zod";',
			"",
			"interface Store {",
			method,
			"}",
			"",
			"export const show = (store: Store) => {",
			"\tconst checked = z.parse(z.custom<Store>(), store);",
			'\treturn checked.list("repository");',
			"};",
			"",
		].join("\n"),
		"lib/declared.ts": [
			"export declare interface Store {",
			method,
			"}",
			"",
		].join("\n"),
		"lib/default.ts": [
			"export default interface Store {",
			method,
			"}",
			"",
		].join("\n"),
		"lib/later.ts": [
			"interface Store {",
			method,
			"}",
			"",
			"export type { Store };",
			"",
		].join("\n"),
		"lib/later-name.ts": [
			"interface Store {",
			method,
			"}",
			"",
			"export type { Store as Choice };",
			"",
		].join("\n"),
		"lib/later-default.ts": [
			"interface Store {",
			method,
			"}",
			"",
			"export type { Store as default };",
			"",
		].join("\n"),
		"lib/optional.ts": [
			'import { z } from "zod";',
			"",
			"export interface Store {",
			"\tlist?(kind: string): Promise<string[]>;",
			"}",
			"",
			"export const show = (store: Store) => {",
			"\tconst checked = z.parse(z.custom<Store>(), store);",
			"\treturn checked.list;",
			"};",
			"",
		].join("\n"),
		"lib/extended.ts": [
			"interface Base {",
			method,
			"}",
			"",
			"export interface Store extends Base {",
			"\tname: string;",
			"}",
			"",
		].join("\n"),
	});
	assert.equal(result.status, 0, result.output);
});

test("edge: refuses every other function that an interface or an object type holds", async () => {
	const result = await runStaticCheck({
		"lib/taking.ts": [
			"export interface Store {",
			"\twatch(handler: () => void): void;",
			"}",
			"",
		].join("\n"),
		"lib/returning.ts": [
			"export interface Store {",
			"\treader(): () => string;",
			"}",
			"",
		].join("\n"),
		"lib/returning-name.ts": [
			"type Read = () => string;",
			"",
			"interface Store {",
			"\treader(): Read;",
			"}",
			"",
			"const show = (store: Store) => store.reader();",
			"",
		].join("\n"),
		"lib/nested.ts": [
			"export interface Store {",
			"\tread(): { done(): void };",
			"}",
			"",
		].join("\n"),
		"lib/property.ts": [
			"export interface Store {",
			"\tdone: () => void;",
			"}",
			"",
		].join("\n"),
		"lib/call.ts": ["export interface Store {", "\t(): void;", "}", ""].join(
			"\n",
		),
		"lib/construct.ts": [
			"export interface Store {",
			"\tnew (): string;",
			"}",
			"",
		].join("\n"),
		"lib/extended.ts": [
			"interface Base {",
			"\tdone: () => void;",
			"}",
			"",
			"export interface Store extends Base {",
			"\tname: string;",
			"}",
			"",
		].join("\n"),
		"lib/extended-type.ts": [
			"type Base = { done(): void };",
			"",
			"export interface Store extends Base {",
			"\tname: string;",
			"}",
			"",
		].join("\n"),
		"lib/type.ts": "export type Option = { done(): void };\n",
		"lib/inline.ts":
			"const run = (option: { done(): void }) => option.done();\n",
	});
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(
		listPluginRefusal(result.output).filter((refusal) =>
			refusal.endsWith("callbacks"),
		),
		[
			"lib/call.ts:1 callbacks",
			"lib/construct.ts:1 callbacks",
			"lib/extended-type.ts:3 callbacks",
			"lib/extended.ts:5 callbacks",
			"lib/inline.ts:1 callbacks",
			"lib/nested.ts:1 callbacks",
			"lib/property.ts:1 callbacks",
			"lib/returning-name.ts:7 callbacks",
			"lib/returning.ts:1 callbacks",
			"lib/taking.ts:1 callbacks",
			"lib/taking.ts:2 callbacks",
			"lib/type.ts:1 callbacks",
		],
		result.output,
	);
});
