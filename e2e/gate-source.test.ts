import { describe, test } from "node:test";
import {
	accept,
	assertImport,
	gate,
	lineListOf,
	listOf,
	listPath,
	refusalListOf,
	refuse,
	refuseEach,
	testImport,
	zodImport,
} from "./support/gate.ts";

const workerReason =
	"A worker imports nothing from `agent/` or `@kanthord/agent`";
const syncReason =
	"A method that blocks the main thread is forbidden in a program";
const wholeReason =
	"A program imports `node:fs` and `node:child_process` by name, never whole";
const inputReason = "does not verify this parameter";
const reExportReason =
	"A program never re-exports from `node:fs` or `node:child_process`";

const nameSchema = "const Name = z.string().trim().min(1);";
const untrusted = "export const echo = (text: string): string => text;\n";

const verifiedOf = (parse: string): string =>
	lineListOf(
		zodImport,
		"",
		nameSchema,
		`export const echo = (text: string): string => ${parse};`,
	);

describe("worker boundary", { concurrency: true }, () => {
	const platform = 'export const platform = "container";\n';

	test("happy case: accepts a worker that imports from client, and a factory outside the worker that imports from agent", async () => {
		const result = await gate({
			"agent/src/platform.ts": platform,
			"client/src/platform.ts":
				'export { platform } from "../../agent/src/platform.ts";\n',
			"client/src/worker/coder.ts":
				'export { platform } from "../platform.ts";\n',
		});
		accept(result);
	});

	test("edge case: refuses each import of a worker from agent", async () => {
		await refuseEach(
			refusalListOf(workerReason, {
				"client/src/worker/package.ts":
					'export { platform } from "@kanthord/agent/src/platform.ts";\n',
				"client/src/worker/root.ts":
					'export { platform } from "@kanthord/agent";\n',
				"client/src/worker/relative.ts":
					'export { platform } from "../../../agent/src/platform.ts";\n',
				"client/src/worker/deep/detour.ts":
					'export { platform } from "../../../../client/../agent/src/platform.ts";\n',
				"client/src/worker/dynamic.ts":
					'export const load = () => import("../../../agent/src/platform.ts");\n',
			}),
			{ "agent/src/platform.ts": platform },
		);
	});
});

describe("sync method", { concurrency: true }, () => {
	const asyncSource = lineListOf(
		'import { spawn } from "node:child_process";',
		'import { constants } from "node:fs";',
		'import { readFile } from "node:fs/promises";',
		"export const used = [constants, readFile, spawn];",
	);
	const syncSource = lineListOf(
		'import { readFileSync } from "node:fs";',
		'export const read = (): string => readFileSync("answer.txt", "utf8");',
	);

	test("happy case: accepts the async methods of node:fs and node:child_process in each program", async () => {
		accept(
			await gate({
				"agent/src/extra.ts": asyncSource,
				"client/src/extra.ts": asyncSource,
				"contracts/src/extra.ts": asyncSource,
			}),
		);
	});

	test("edge case: accepts a sync method in e2e, in checks, outside the programs and in a test file of a program", async () => {
		accept(
			await gate({
				"e2e/extra.ts": syncSource,
				"checks/extra.ts": syncSource,
				"src/extra.ts": syncSource,
				"client/src/extra.test.ts": lineListOf(
					assertImport,
					'import { readFileSync } from "node:fs";',
					testImport,
					"",
					'test("happy case: the file is read", () => {',
					'	assert.equal(typeof readFileSync, "function");',
					"});",
				),
				[listPath]: listOf([
					{
						path: "client/src/extra.test.ts",
						kind: "unit",
						reason: "No program reads the file.",
					},
				]),
			}),
		);
	});

	test("edge case: refuses each sync method and each whole import of node:fs or node:child_process in a program", async () => {
		await refuseEach([
			...refusalListOf(syncReason, {
				"client/src/named.ts": syncSource,
				"contracts/src/renamed.ts": lineListOf(
					'import { readFileSync as read } from "fs";',
					"export const used = read;",
				),
				"agent/src/child.ts": lineListOf(
					'import { execFileSync } from "child_process";',
					"export const used = execFileSync;",
				),
			}),
			...refusalListOf(wholeReason, {
				"client/src/default.ts": lineListOf(
					'import fs from "node:fs";',
					"export const used = fs;",
				),
				"client/src/namespace.ts": lineListOf(
					'import * as child from "node:child_process";',
					"export const used = child;",
				),
				"agent/src/dynamic.ts":
					'export const load = () => import("node:fs");\n',
				"contracts/src/builtin.ts":
					'export const load = () => process.getBuiltinModule("fs");\n',
			}),
			...refusalListOf(reExportReason, {
				"client/src/re-export.ts": 'export { readFileSync } from "node:fs";\n',
				"agent/src/re-export-all.ts": 'export * from "child_process";\n',
				"contracts/src/re-export-whole.ts": 'export * as fs from "node:fs";\n',
			}),
		]);
	});
});

describe("input check", { concurrency: true }, () => {
	test("happy case: accepts a door that parses each parameter first, and a function or method that trusts its parameters", async () => {
		accept(
			await gate({
				"contracts/src/door.ts": lineListOf(
					zodImport,
					"",
					nameSchema,
					"const Pair = z.strictObject({ left: z.number(), right: z.number() });",
					"",
					"const trimmed = (text: string): string => text.trim();",
					"",
					"export const lengthOf = (text: string): number => z.parse(Name, text).length;",
					"",
					"export const sumOf = (left: number, right: number): number => {",
					"\tconst pair = z.parse(Pair, { left, right });",
					"\treturn pair.left + pair.right;",
					"};",
					"",
					"export function nameOf(value: unknown): string {",
					"\tconst result = z.safeParse(Name, value);",
					'\treturn result.success ? trimmed(result.data) : "";',
					"}",
				),
				"agent/src/door.ts": lineListOf(
					'import * as zod from "zod";',
					'import { z as schema } from "zod";',
					"",
					"export const lengthOf = (text: string): number =>",
					"\tzod.parse(zod.string(), text).length;",
					"",
					"export const sizeOf = (text: string): number =>",
					"\tschema.parse(schema.string(), text).length;",
				),
				"client/src/door.ts": lineListOf(
					zodImport,
					"",
					nameSchema,
					"",
					"export class Greeter {",
					"\treadonly #name: string;",
					"",
					"\tconstructor(name: string) {",
					"\t\tthis.#name = z.parse(Name, name);",
					"\t}",
					"",
					"\tgreet(other: string): string {",
					"\t\treturn this.#joined(z.parse(Name, other));",
					"\t}",
					"",
					"\tprotected farewell(other: string): string {",
					"\t\treturn this.#joined(z.parse(z.string(), other));",
					"\t}",
					"",
					"\t#joined(other: string): string {",
					'\t\treturn this.shout([this.#name, other].join(" "));',
					"\t}",
					"",
					"\tprivate shout(text: string): string {",
					"\t\treturn text.toUpperCase();",
					"\t}",
					"}",
				),
			}),
		);
	});

	test("edge case: accepts a door outside the programs or in a test file, and a door with no parameter or an unused one", async () => {
		accept(
			await gate({
				"src/door.ts": untrusted,
				"e2e/door.ts": untrusted,
				"checks/door.ts": untrusted,
				"client/src/door.test.ts": lineListOf(
					assertImport,
					testImport,
					"",
					"export const echo = (text: string): string => text;",
					"",
					'test("happy case: echo returns its input", () => {',
					'\tassert.equal(echo("one"), "one");',
					"});",
				),
				[listPath]: listOf([
					{
						path: "client/src/door.test.ts",
						kind: "unit",
						reason: "No program echoes a text.",
					},
				]),
				"agent/src/door.ts": lineListOf(
					"export const now = (): number => Date.now();",
					"export const zero = (_value: unknown): number => 0;",
				),
			}),
		);
	});

	test("edge case: refuses each door whose parameter is not first parsed", async () => {
		await refuseEach(
			refusalListOf(inputReason, {
				"contracts/src/arrow.ts": untrusted,
				"contracts/src/used-first.ts": lineListOf(
					zodImport,
					"",
					nameSchema,
					"export function echo(text: string): string {",
					"\tconsole.log(text);",
					"\treturn z.parse(Name, text);",
					"}",
				),
				"contracts/src/named.ts": lineListOf(
					"const echo = (text: string): string => text;",
					"export { echo as said };",
				),
				"contracts/src/default.ts":
					"export default (text: string): string => text;\n",
				"contracts/src/method-form.ts": verifiedOf("Name.parse(text)"),
				"contracts/src/local-z.ts": lineListOf(
					"const z = {",
					"\tparse: (_schema: unknown, value: string): string => value,",
					"};",
					"export const echo = (text: string): string => z.parse(0, text);",
				),
				"contracts/src/builtin.ts": lineListOf(
					"export const read = (text: string): unknown => JSON.parse(text);",
				),
				"contracts/src/wrapped.ts": lineListOf(
					zodImport,
					"",
					nameSchema,
					"export const echo = (text: string): string =>",
					"\tz.parse(Name, text.trim());",
				),
				"contracts/src/helper.ts": lineListOf(
					zodImport,
					"",
					nameSchema,
					"const checked = (text: string): string => z.parse(Name, text);",
					"export const echo = (text: string): string => checked(text);",
				),
				"contracts/src/destructured.ts": lineListOf(
					"export interface EchoParams {",
					"\ttext: string;",
					"}",
					"export const echo = ({ text }: EchoParams): string => text;",
				),
				"client/src/method.ts": lineListOf(
					"export class Echo {",
					"\tsay(text: string): string {",
					"\t\treturn text;",
					"\t}",
					"}",
				),
				"client/src/protected.ts": lineListOf(
					"export class Echo {",
					"\tprotected say(text: string): string {",
					"\t\treturn text;",
					"\t}",
					"}",
				),
				"client/src/static.ts": lineListOf(
					"export class Echo {",
					"\tstatic say(text: string): string {",
					"\t\treturn text;",
					"\t}",
					"}",
				),
				"client/src/constructor.ts": lineListOf(
					"export class Echo {",
					"\treadonly #text: string;",
					"",
					"\tconstructor(text: string) {",
					"\t\tthis.#text = text;",
					"\t}",
					"",
					"\tget text(): string {",
					"\t\treturn this.#text;",
					"\t}",
					"}",
				),
				"client/src/setter.ts": lineListOf(
					"export class Echo {",
					'\t#text = "";',
					"",
					"\tset text(text: string) {",
					"\t\tthis.#text = text;",
					"\t}",
					"",
					"\tget text(): string {",
					"\t\treturn this.#text;",
					"\t}",
					"}",
				),
				"client/src/property.ts": lineListOf(
					"export class Echo {",
					"\tsay = (text: string): string => text;",
					"}",
				),
				"agent/src/inner.ts": lineListOf(
					"class Echo {",
					"\tsay(text: string): string {",
					"\t\treturn text;",
					"\t}",
					"}",
					"",
					"export const echo = new Echo();",
				),
			}),
		);
	});

	test("edge case: refuses a parse whose schema is not a zod schema", async () => {
		refuse(
			await gate({
				"contracts/src/fake.ts": verifiedOf("z.parse([Name], text)"),
			}),
			/contracts\/src\/fake\.ts\(4,55\): error TS2739: Type .ZodString\[\]. is missing the following properties from type .\$ZodType/,
		);
	});
});
