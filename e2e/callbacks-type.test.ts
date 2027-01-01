import assert from "node:assert/strict";
import { test } from "node:test";
import { listPluginRefusal } from "./support/refusal.ts";
import { runStaticCheck } from "./support/repository.ts";

test("accepts an exported type without a function, and a type with one that is not exported", async () => {
	const result = await runStaticCheck({
		"lib/data.ts": [
			"type Run = () => number;",
			"",
			"interface Reader {",
			"\tread: Run;",
			"}",
			"",
			"class Store {",
			"\tread: Run = () => 1;",
			"}",
			"",
			"export type Task = { name: string; child: Task[] };",
			"",
			"export type Key = keyof Reader;",
			"",
			"export type Count = ReturnType<Run>;",
			"",
			"export interface Named {",
			"\tname: string;",
			"}",
			"",
			"export class Option {",
			'\tname: string = "a";',
			"\tread() {",
			"\t\treturn this.name;",
			"\t}",
			"}",
			"",
			"export const store: Reader = new Store();",
			"",
		].join("\n"),
		"lib/later.ts": [
			"type Task = { name: string };",
			"",
			"export type { Task };",
			"",
		].join("\n"),
	});
	assert.equal(result.status, 0, result.output);
});

test("edge: refuses an exported type, interface or class that holds a function", async () => {
	const result = await runStaticCheck({
		"lib/alias.ts": "export type Run = () => void;\n",
		"lib/property.ts": "export type Option = { done: () => void };\n",
		"lib/method.ts": "export interface Option {\n\tdone: () => void;\n}\n",
		"lib/class.ts":
			"export class Option {\n\tdone: () => void = () => {};\n}\n",
		"lib/reach.ts": [
			"type Done = () => void;",
			"",
			"export type Option = { inner: Done[] };",
			"",
		].join("\n"),
		"lib/generic.ts": "export type List<Item extends () => void> = Item[];\n",
		"lib/index.ts": [
			"type Option = { run: () => void };",
			"",
			'export type Run = Option["run"];',
			"",
		].join("\n"),
		"lib/declared.ts": "export declare type Run = () => void;\n",
		"lib/declared-class.ts":
			"export declare class Option {\n\tdone: () => void;\n}\n",
		"lib/declared-interface.ts":
			"export declare interface Option {\n\tdone: () => void;\n}\n",
		"lib/default-class.ts":
			"export default class {\n\tdone: () => void = () => {};\n}\n",
		"lib/default-interface.ts":
			"export default interface Option {\n\tdone: () => void;\n}\n",
		"lib/later-type.ts": [
			"type Handler = () => void;",
			"",
			"export type { Handler };",
			"",
		].join("\n"),
		"lib/later-name.ts": [
			"interface Option {",
			"\tdone: () => void;",
			"}",
			"",
			"export type { Option as Choice };",
			"",
		].join("\n"),
		"lib/later-class.ts": [
			"class Option {",
			"\tdone: () => void = () => {};",
			"}",
			"",
			"export { Option };",
			"",
		].join("\n"),
		"lib/later-default.ts": [
			"interface Option {",
			"\tdone: () => void;",
			"}",
			"",
			"export type { Option as default };",
			"",
		].join("\n"),
		"lib/default-parameter.ts": [
			"export default class Option {",
			"\tdone: () => void = () => {};",
			"}",
			"",
			"export const run = (option: Option) => option.done();",
			"",
		].join("\n"),
	});
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(
		listPluginRefusal(result.output).filter((refusal) =>
			refusal.endsWith("callbacks"),
		),
		[
			"lib/alias.ts:1 callbacks",
			"lib/class.ts:1 callbacks",
			"lib/declared-class.ts:1 callbacks",
			"lib/declared-interface.ts:1 callbacks",
			"lib/declared.ts:1 callbacks",
			"lib/default-class.ts:1 callbacks",
			"lib/default-interface.ts:1 callbacks",
			"lib/default-parameter.ts:1 callbacks",
			"lib/default-parameter.ts:5 callbacks",
			"lib/generic.ts:1 callbacks",
			"lib/index.ts:3 callbacks",
			"lib/later-class.ts:1 callbacks",
			"lib/later-default.ts:1 callbacks",
			"lib/later-name.ts:1 callbacks",
			"lib/later-type.ts:1 callbacks",
			"lib/method.ts:1 callbacks",
			"lib/property.ts:1 callbacks",
			"lib/reach.ts:3 callbacks",
		],
		result.output,
	);
});
