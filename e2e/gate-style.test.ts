import { describe, test } from "node:test";
import {
	accept,
	gate,
	indent,
	lineListOf,
	refusalListOf,
	refuseEach,
	testSourceOf,
	zodImport,
} from "./support/gate.ts";

const suppression = ["biome", "ignore"].join("-");
const commentReason = "A code comment is forbidden";
const regexReason = "A regular expression is forbidden";
const markerReason =
	"The marker comment has no regular expression in its statement";
const countReason = "A parameter list holds at most three parameters";
const paramsTypeReason =
	"The parameter `params` has a named type that ends with `Params`";
const inlineTypeReason = "An inline object type is forbidden";
const sumParams = "export interface SumParams {\n\textra: number;\n}\n";
const marker = "// allow-regex: the standard defines this pattern";
const hasDigit =
	"export const hasDigit = (text: string): boolean => /[0-9]/.test(text);";

const digitOf = (construction: string): string =>
	`export const digit = ${construction};\n`;

const proxyHandler = [
	"\tset(target, params, value, receiver): boolean {",
	"\t\treturn Reflect.set(target, params, value, receiver);",
	"\t},",
];

const lengthReason = "This file has too many lines";
const sourceLimit = 500;
const testLimit = 1000;
const testFrameSize = 5;

const valueLineOf = (position: number): string =>
	`export const value${position} = ${position};`;

const sourceOf = (lineCount: number): string =>
	lineListOf(...Array.from({ length: lineCount }, (_, at) => valueLineOf(at)));

const spacedSourceOf = (lineCount: number): string =>
	lineListOf(
		...Array.from({ length: lineCount }, (_, at) =>
			at % 2 === 0 ? valueLineOf(at) : "",
		),
	);

const longTestOf = (lineCount: number): string =>
	testSourceOf(
		'test("happy case: one is one", () => {',
		...Array.from(
			{ length: lineCount - testFrameSize },
			() => "\tassert.equal(1, 1);",
		),
		"});",
	);

describe("comment", { concurrency: true }, () => {
	test("happy case: accepts comment-like text that is not a comment", async () => {
		accept(
			await gate({
				"src/extra.ts": lineListOf(
					"#!/usr/bin/env node",
					'export const line = "// text";',
					"export const block = `/* text */ $".concat("{line}`;"),
					"// allow-regex: the case needs a pattern that looks like a comment",
					"export const pattern = /\\/\\/text/;",
				),
			}),
		);
	});

	test("edge case: refuses each kind of comment", async () => {
		const mistyped = 'export const extra: number = "one";\n';
		await refuseEach(
			refusalListOf(commentReason, {
				"src/line.ts": "// note\nexport const extra = 1;\n",
				"src/block.ts": "export const extra = 1; /* note */\n",
				"src/doc.ts": "/** note */\nexport const extra = 1;\n",
				"src/end.ts": "export const extra = 1;\n// note\n",
				"src/expect-error.ts": `// @ts-expect-error\n${mistyped}`,
				"src/ignore.ts": `// @ts-ignore\n${mistyped}`,
				"src/nocheck.ts": `// @ts-nocheck\n${mistyped}`,
			}),
		);
	});

	test("edge case: refuses a linter suppression comment", async () => {
		await refuseEach([
			{
				path: "src/extra.ts",
				source: `// ${suppression} lint/plugin: silence\n// note\nexport const extra = 1;\n`,
				reason: "a suppression comment is forbidden",
			},
		]);
	});
});

describe("singular name", { concurrency: true }, () => {
	test("happy case: accepts singular names", async () => {
		accept(
			await gate({
				"src/extra.ts": lineListOf(
					zodImport,
					"",
					"export const Task = z.strictObject({",
					"\tstatus: z.int(),",
					"\tduration_ms: z.int(),",
					"});",
					"export const isReady = true;",
					"export const hasAccess = false;",
					"export const glass = 1;",
					"export const bonus = 2;",
					"export const analysis = 3;",
					"export const series = 4;",
				),
			}),
		);
	});

	test("edge case: accepts the named exceptions and a plural name that a library owns", async () => {
		accept(
			await gate({
				"src/exception.ts": lineListOf(
					zodImport,
					"",
					"export const Task = z.strictObject({",
					"\tbindings: z.string(),",
					"\texternals: z.string(),",
					"\tmounts: z.string(),",
					"\tvariables: z.string(),",
					"\terrors: z.string(),",
					"\tresults: z.object({ tests: z.array(z.string()) }),",
					"\tf2p_node_ids: z.array(z.string()),",
					"});",
					"export const errorsOfMounts = 1;",
				),
				"src/library.ts": lineListOf(
					'import { parseArgs } from "node:util";',
					"",
					"export const argument = parseArgs({",
					'\toptions: { file: { type: "string" } },',
					"});",
				),
			}),
		);
	});

	test("edge case: refuses each plural name", async () => {
		await refuseEach([
			{
				path: "src/variable.ts",
				source: "export const items = [1];\n",
				reason: 'The name "items" holds the plural word "items"',
			},
			{
				path: "src/inside.ts",
				source: "export const filesIn = 1;\n",
				reason: 'The name "filesIn" holds the plural word "files"',
			},
			{
				path: "src/irregular.ts",
				source: "export const children = [1];\n",
				reason: 'The name "children" holds the plural word "children"',
			},
			{
				path: "src/member.ts",
				source: "export interface Task {\n\tlabels: string;\n}\n",
				reason: 'The name "labels" holds the plural word "labels"',
			},
			{
				path: "src/schema.ts",
				source: lineListOf(
					zodImport,
					"",
					"export const Task = z.strictObject({ labels: z.string() });",
				),
				reason: 'The name "labels" holds the plural word "labels"',
			},
			{
				path: "src/wrapped-schema.ts",
				source: lineListOf(
					zodImport,
					"",
					"export const Task = z",
					"\t.strictObject({",
					"\t\tlabels: z.string(),",
					"\t\totherFieldWithAVeryLongNameToForceWrap: z.string(),",
					"\t})",
					"\t.describe(",
					'\t\t"a very long description that forces the chain to break across lines",',
					"\t);",
				),
				reason: 'The name "labels" holds the plural word "labels"',
			},
			{
				path: "src/extended-schema.ts",
				source: lineListOf(
					zodImport,
					"",
					"export const Base = z.strictObject({ name: z.string() });",
					"export const Task = Base.extend({ labels: z.string() });",
				),
				reason: 'The name "labels" holds the plural word "labels"',
			},
			{
				path: "src/private-field.ts",
				source: lineListOf(
					"export class Box {",
					"\t#items: number[] = [];",
					"",
					"\tsize(): number {",
					"\t\treturn this.#items.length;",
					"\t}",
					"}",
				),
				reason: 'The name "#items" holds the plural word "items"',
			},
			{
				path: "src/outside-basic-plane.ts",
				source: 'export interface Task {\n\t"\u{1F600}itemsList": string;\n}\n',
				reason: 'holds the plural word "items"',
			},
		]);
	});
});

describe("parameter list", { concurrency: true }, () => {
	test("happy case: accepts one, two and three parameters that end with params", async () => {
		accept(
			await gate({
				"src/extra.ts": lineListOf(
					sumParams,
					"export const one = (params: SumParams): number => params.extra;",
					"",
					"export const two = (first: number, params: SumParams): number =>",
					"\tfirst + params.extra;",
					"",
					"export const three = (",
					"\tfirst: number,",
					"\tsecond: number,",
					"\tparams: SumParams,",
					"): number => first + second + params.extra;",
				),
			}),
		);
	});

	test("edge case: accepts each function that a library call receives", async () => {
		accept(
			await gate({
				"src/callback.ts": lineListOf(
					"export const total = [1, 2].reduce(",
					"\t(sum, value, index) => sum + value + index,",
					"\t0,",
					");",
				),
				"src/method.ts": lineListOf(
					"export const guarded = new Proxy(",
					"\t{},",
					"\t{",
					...indent(proxyHandler),
					"\t},",
					");",
				),
				"src/arrow-property.ts": lineListOf(
					"export const guarded = new Proxy(",
					"\t{},",
					"\t{",
					"\t\tset: (target, params, value, receiver): boolean =>",
					"\t\t\tReflect.set(target, params, value, receiver),",
					"\t},",
					");",
				),
				"src/array-element.ts": lineListOf(
					"export const handlerList = Array.from([",
					"\t(a: number, b: number, c: number, d: number): number => a + b + c + d,",
					"]);",
				),
				"src/returned-method.ts": lineListOf(
					"export const handlerList = [1].map(() => ({",
					"\tsum(a: number, b: number, c: number, d: number): number {",
					"\t\treturn a + b + c + d;",
					"\t},",
					"}));",
				),
				"src/satisfies.ts": lineListOf(
					"export const guarded = new Proxy({}, {",
					...proxyHandler,
					"} satisfies ProxyHandler<object>);",
				),
				"src/as.ts": lineListOf(
					"export const guarded = new Proxy({}, {",
					...proxyHandler,
					"} as ProxyHandler<object>);",
				),
				"src/conditional.ts": lineListOf(
					"export const guarded = new Proxy(",
					"\t{},",
					"\tMath.random() > 0.5",
					"\t\t? {",
					...indent(indent(indent(proxyHandler))),
					"\t\t\t}",
					"\t\t: {},",
					");",
				),
			}),
		);
	});

	test("edge case: refuses each list that breaks a rule", async () => {
		await refuseEach([
			{
				path: "src/four.ts",
				source:
					"export const sum = (a: number, b: number, c: number, d: number): number =>\n\ta + b + c + d;\n",
				reason: countReason,
			},
			{
				path: "src/third-name.ts",
				source:
					"export const sum = (a: number, b: number, c: number): number =>\n\ta + b + c;\n",
				reason: "The third parameter is named `params`",
			},
			{
				path: "src/params-first.ts",
				source: lineListOf(
					sumParams,
					"export const sum = (params: SumParams, first: number): number =>",
					"\tfirst + params.extra;",
				),
				reason: "The parameter `params` is the last parameter",
			},
			{
				path: "src/params-type.ts",
				source: "export const sum = (params: number): number => params;\n",
				reason: paramsTypeReason,
			},
			{
				path: "src/wrapped-params-type.ts",
				source: lineListOf(
					sumParams,
					"export const sum = (params: Partial<SumParams>): number =>",
					"\tparams.extra ?? 0;",
				),
				reason: paramsTypeReason,
			},
			{
				path: "src/constructor.ts",
				source: lineListOf(
					"export class Box {",
					"\twidth: number;",
					"",
					"\tconstructor(a: number, b: number, c: number, d: number) {",
					"\t\tthis.width = a + b + c + d;",
					"\t}",
					"}",
				),
				reason: countReason,
			},
			{
				path: "src/own-method.ts",
				source: lineListOf(
					"export const handler = {",
					"\tsum(a: number, b: number, c: number, d: number): number {",
					"\t\treturn a + b + c + d;",
					"\t},",
					"};",
				),
				reason: countReason,
			},
			{
				path: "src/function-type.ts",
				source:
					"export type Handler = (a: number, b: number, c: number, d: number) => void;\n",
				reason: countReason,
			},
		]);
	});
});

describe("inline object type", { concurrency: true }, () => {
	test("happy case: accepts an interface with a name", async () => {
		accept(
			await gate({
				"src/extra.ts": lineListOf(
					"export interface Box {",
					"\twidth: number;",
					"}",
					"",
					"export const width = (box: Box): number => box.width;",
				),
			}),
		);
	});

	test("edge case: accepts a mapped type", async () => {
		accept(
			await gate({
				"src/extra.ts":
					'export type Flag = { [Key in "on" | "off"]: boolean };\n',
			}),
		);
	});

	test("edge case: refuses an inline object type of a parameter and of a type alias", async () => {
		await refuseEach([
			{
				path: "src/parameter.ts",
				source:
					"export const width = (box: { width: number }): number => box.width;\n",
				reason: inlineTypeReason,
			},
			{
				path: "src/alias.ts",
				source: "export type Box = { width: number };\n",
				reason: inlineTypeReason,
			},
		]);
	});
});

describe("regular expression", { concurrency: true }, () => {
	test("happy case: accepts a regular expression under the marker comment", async () => {
		accept(await gate({ "src/extra.ts": `${marker}\n${hasDigit}\n` }));
	});

	test("edge case: accepts a regular expression in a test file and a member named RegExp that is not global", async () => {
		accept(
			await gate({
				"src/extra.ts": "export const extra = { RegExp: 1 }.RegExp;\n",
				"e2e/extra.test.ts": testSourceOf(
					'test("happy case: a text holds a digit", () => {',
					'\tassert.match("a1", /[0-9]/);',
					"});",
				),
			}),
		);
	});

	test("edge case: refuses each regular expression without the marker comment", async () => {
		await refuseEach(
			refusalListOf(regexReason, {
				"src/literal.ts": `${hasDigit}\n`,
				"src/next-statement.ts": lineListOf(
					marker,
					hasDigit,
					"export const hasLetter = (text: string): boolean =>",
					"\t/[a-z]/.test(text);",
				),
				"src/new.ts": digitOf('new RegExp("[0-9]")'),
				"src/call.ts": digitOf('RegExp("[0-9]")'),
				"src/global.ts": digitOf('new globalThis.RegExp("[0-9]")'),
				"src/computed.ts": digitOf('new globalThis["RegExp"]("[0-9]")'),
				"src/parenthesized.ts": digitOf('new (RegExp)("[0-9]")'),
				"src/reference.ts": digitOf("RegExp"),
			}),
		);
	});

	test("edge case: refuses each marker comment that is misplaced", async () => {
		await refuseEach([
			{
				path: "src/no-reason.ts",
				source: `// allow-regex:\n${hasDigit}\n`,
				reason: commentReason,
			},
			{
				path: "src/no-regex.ts",
				source: `${marker}\nexport const extra = 1;\n`,
				reason: markerReason,
			},
			{
				path: "src/above-function.ts",
				source: lineListOf(
					marker,
					"export const hasDigit = (text: string): boolean => {",
					"\treturn /[0-9]/.test(text);",
					"};",
				),
				reason: markerReason,
			},
			{
				path: "e2e/extra.test.ts",
				source: testSourceOf(
					'test("happy case: a text holds a digit", () => {',
					`\t${marker}`,
					'\tassert.match("a1", /[0-9]/);',
					"});",
				),
				reason: commentReason,
			},
		]);
	});
});

describe("file length", { concurrency: true }, () => {
	test("happy case: accepts a source file of 500 lines, a support file of 500 lines and a test file of 1,000 lines", async () => {
		accept(
			await gate({
				"src/long.ts": sourceOf(sourceLimit),
				"e2e/support/long.ts": sourceOf(sourceLimit),
				"e2e/long.test.ts": longTestOf(testLimit),
			}),
		);
	});

	test("edge case: refuses a source file and a support file of 501 lines, with the blank lines counted, and a test file of 1,001 lines", async () => {
		await refuseEach(
			refusalListOf(lengthReason, {
				"src/long.ts": sourceOf(sourceLimit + 1),
				"src/spaced.ts": spacedSourceOf(sourceLimit + 1),
				"e2e/support/long.ts": sourceOf(sourceLimit + 1),
				"e2e/long.test.ts": longTestOf(testLimit + 1),
			}),
		);
	});
});
