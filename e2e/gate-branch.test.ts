import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
	accept,
	gate,
	indent,
	lineListOf,
	refusalListOf,
	refuseEach,
	testSourceOf,
} from "./support/gate.ts";

const elseReason = "An `else` is forbidden";
const nestedBranchReason = "A branch sits inside no other branch";
const functionFieldReason = "A field of a `*Params` type is never a function";
const functionParameterReason = "A parameter is never a function";
const functionSchemaReason =
	"A field of a `*Params` schema never accepts a function";
const nestedFunctionReason =
	"A function is declared at the top level of a file";
const nestedTernaryReason = "noNestedTernary";

const valueListFunctionOf = (...lineList: string[]): string =>
	lineListOf(
		"export const run = (valueList: number[]): void => {",
		...indent(lineList),
		"};",
	);

const valueFunctionOf = (...lineList: string[]): string =>
	lineListOf(
		"export const run = (value: number): number => {",
		...indent(lineList),
		"};",
	);

const boxFunctionOf = (...lineList: string[]): string =>
	lineListOf(
		"export const boxOf = (width: number): object => {",
		"\tclass Box {",
		...indent(indent(lineList)),
		"\t}",
		"\treturn new Box();",
		"};",
	);

const logIfSeveral = [
	"if (valueList.length > 1) {",
	"\tconsole.log(valueList);",
	"}",
];

describe("linear branch", { concurrency: true }, () => {
	test("happy case: accepts guards that return early, and then the happy case", async () => {
		accept(
			await gate({
				"src/guard.ts": lineListOf(
					"export const signOf = (value: number): string => {",
					"\tif (Number.isNaN(value)) {",
					'\t\tthrow new TypeError("The value is not a number.");',
					"\t}",
					"\tif (value < 0) {",
					'\t\treturn "negative";',
					"\t}",
					'\treturn value === 0 ? "zero" : "positive";',
					"};",
				),
				"src/sequence.ts": valueListFunctionOf(
					...logIfSeveral,
					"for (const value of valueList) {",
					"\tconsole.log(value);",
					"}",
				),
				"src/switch.ts": lineListOf(
					"export const nameOf = (code: number): string => {",
					"\tswitch (code) {",
					"\t\tcase 0:",
					'\t\t\treturn "zero";',
					"\t\tdefault:",
					'\t\t\treturn "other";',
					"\t}",
					"};",
				),
				"src/try.ts": lineListOf(
					"export const parse = (text: string): unknown => {",
					"\ttry {",
					"\t\treturn JSON.parse(text);",
					"\t} catch {",
					"\t\treturn undefined;",
					"\t}",
					"};",
				),
			}),
		);
	});

	test("edge case: accepts a function that a call receives, and a branch inside it", async () => {
		accept(
			await gate({
				"src/callback.ts": valueListFunctionOf(
					"for (const value of valueList) {",
					"\tqueueMicrotask(() => {",
					"\t\tif (value > 0) {",
					"\t\t\tconsole.log(value);",
					"\t\t}",
					"\t});",
					"}",
				),
				"src/handler.ts": lineListOf(
					"export const guard = (target: object): object =>",
					"\tnew Proxy(target, {",
					"\t\tget(inner, key): unknown {",
					"\t\t\treturn Reflect.get(inner, key);",
					"\t\t},",
					"\t\thas: (inner, key): boolean => Reflect.has(inner, key),",
					"\t});",
				),
				"src/member.ts": lineListOf(
					"export class Box {",
					"\twidth = 0;",
					"",
					"\tgrow(step: number): number {",
					"\t\tif (step < 0) {",
					"\t\t\treturn this.width;",
					"\t\t}",
					"\t\tthis.width += step;",
					"\t\treturn this.width;",
					"\t}",
					"}",
				),
				"src/accessor.ts": lineListOf(
					"export const sized = (target: object): object =>",
					"\tObject.assign(target, {",
					"\t\tget size(): number {",
					"\t\t\treturn 1;",
					"\t\t},",
					"\t\tset size(value: number) {",
					"\t\t\tconsole.log(value);",
					"\t\t},",
					"\t});",
				),
			}),
		);
	});

	test("edge case: accepts an if inside each kind of loop", async () => {
		accept(
			await gate({
				"src/if-in-for-of.ts": valueListFunctionOf(
					"for (const value of valueList) {",
					"\tif (value > 0) {",
					"\t\tcontinue;",
					"\t}",
					"\tconsole.log(value);",
					"}",
				),
				"src/if-in-for-in.ts": valueListFunctionOf(
					"for (const key in valueList) {",
					...indent(logIfSeveral),
					"\tconsole.log(key);",
					"}",
				),
				"src/if-in-for.ts": valueListFunctionOf(
					"for (let step = 0; step < 2; step += 1) {",
					...indent(logIfSeveral),
					"}",
				),
				"src/if-in-while.ts": valueListFunctionOf(
					"while (valueList.length > 0) {",
					...indent(logIfSeveral),
					"\tvalueList.pop();",
					"}",
				),
				"src/if-in-do-while.ts": valueListFunctionOf(
					"do {",
					...indent(logIfSeveral),
					"\tvalueList.pop();",
					"} while (valueList.length > 0);",
				),
			}),
		);
	});

	test("edge case: refuses each else, each nested ternary and each branch inside a branch", async () => {
		const logIfAny = ["if (valueList.length > 0) {", "\tconsole.log(1);"];
		await refuseEach([
			{
				path: "src/else-in-for.ts",
				source: valueListFunctionOf(
					"for (const value of valueList) {",
					"\tif (value > 0) {",
					"\t\tconsole.log(1);",
					"\t} else {",
					"\t\tconsole.log(0);",
					"\t}",
					"}",
				),
				reason: elseReason,
			},
			{
				path: "src/else.ts",
				source: valueListFunctionOf(
					...logIfAny,
					"} else {",
					"\tconsole.log(0);",
					"}",
				),
				reason: elseReason,
			},
			{
				path: "src/else-if.ts",
				source: valueListFunctionOf(
					...logIfAny,
					"} else if (valueList.length > 1) {",
					"\tconsole.log(2);",
					"}",
				),
				reason: elseReason,
			},
			{
				path: "src/ternary.ts",
				source: lineListOf(
					"export const signOf = (value: number): string =>",
					'\tvalue < 0 ? "negative" : value === 0 ? "zero" : "positive";',
				),
				reason: nestedTernaryReason,
			},
			...refusalListOf(nestedBranchReason, {
				"src/if-in-if.ts": valueListFunctionOf(
					"if (valueList.length > 0) {",
					...indent(logIfSeveral),
					"}",
				),
				"src/if-in-if-in-for.ts": valueListFunctionOf(
					"for (const value of valueList) {",
					"\tif (value > 0) {",
					...indent(indent(logIfSeveral)),
					"\t}",
					"}",
				),
				"src/switch-in-for.ts": valueListFunctionOf(
					"for (const value of valueList) {",
					"\tswitch (value) {",
					"\t\tcase 0:",
					"\t\t\tbreak;",
					"\t\tdefault:",
					"\t\t\tconsole.log(value);",
					"\t}",
					"}",
				),
				"src/try-in-for.ts": valueListFunctionOf(
					"for (const value of valueList) {",
					"\ttry {",
					"\t\tconsole.log(value);",
					"\t} catch {",
					"\t\tvalueList.pop();",
					"\t}",
					"}",
				),
				"src/for-of-in-if.ts": valueListFunctionOf(
					"if (valueList.length > 1) {",
					"\tfor (const value of valueList) {",
					"\t\tconsole.log(value);",
					"\t}",
					"}",
				),
				"src/for-in-in-if.ts": valueListFunctionOf(
					"if (valueList.length > 1) {",
					"\tfor (const key in valueList) {",
					"\t\tconsole.log(key);",
					"\t}",
					"}",
				),
				"src/for-in-if.ts": valueListFunctionOf(
					"if (valueList.length > 1) {",
					"\tfor (let step = 0; step < 2; step += 1) {",
					"\t\tconsole.log(step);",
					"\t}",
					"}",
				),
				"src/while-in-if.ts": valueListFunctionOf(
					"if (valueList.length > 1) {",
					"\twhile (valueList.length > 0) {",
					"\t\tvalueList.pop();",
					"\t}",
					"}",
				),
				"src/do-while-in-if.ts": valueListFunctionOf(
					"if (valueList.length > 1) {",
					"\tdo {",
					"\t\tvalueList.pop();",
					"\t} while (valueList.length > 0);",
					"}",
				),
				"src/for-in-for.ts": valueListFunctionOf(
					"for (const value of valueList) {",
					"\tfor (const other of valueList) {",
					"\t\tconsole.log(value + other);",
					"\t}",
					"}",
				),
				"src/if-in-switch.ts": valueListFunctionOf(
					"switch (valueList.length) {",
					"\tcase 0:",
					"\t\tbreak;",
					"\tdefault:",
					...indent(indent(logIfSeveral)),
					"}",
				),
				"src/switch-in-if.ts": valueListFunctionOf(
					"if (valueList.length > 1) {",
					"\tswitch (valueList.length) {",
					"\t\tcase 2:",
					"\t\t\tbreak;",
					"\t\tdefault:",
					"\t\t\tconsole.log(valueList);",
					"\t}",
					"}",
				),
				"src/if-in-try.ts": valueListFunctionOf(
					"try {",
					...indent(logIfSeveral),
					"} finally {",
					"\tvalueList.pop();",
					"}",
				),
				"src/if-in-catch.ts": valueListFunctionOf(
					"try {",
					"\tvalueList.pop();",
					"} catch {",
					...indent(logIfSeveral),
					"}",
				),
				"src/try-in-if.ts": valueListFunctionOf(
					"if (valueList.length > 1) {",
					"\ttry {",
					"\t\tvalueList.pop();",
					"\t} catch {",
					"\t\tconsole.log(valueList);",
					"\t}",
					"}",
				),
			}),
		]);
	});

	test("edge case: refuses each function inside a function that no call receives", async () => {
		const result = await refuseEach(
			refusalListOf(nestedFunctionReason, {
				"src/declaration.ts": valueFunctionOf(
					"function double(input: number): number {",
					"\treturn input * 2;",
					"}",
					"return double(value);",
				),
				"src/arrow.ts": valueFunctionOf(
					"const double = (input: number): number => input * 2;",
					"return double(value);",
				),
				"src/method.ts": valueFunctionOf(
					"const handler = {",
					"\tdouble(): number {",
					"\t\treturn value * 2;",
					"\t},",
					"};",
					"return handler.double();",
				),
				"src/returned.ts": lineListOf(
					"export const adderOf = (step: number): ((value: number) => number) => {",
					"\treturn (value) => value + step;",
					"};",
				),
				"src/in-callback.ts": lineListOf(
					"export const doubleList = [1].map((value) => {",
					"\tconst double = (input: number): number => input * 2;",
					"\treturn double(value);",
					"});",
				),
				"e2e/extra.test.ts": testSourceOf(
					'test("happy case: two is twice one", () => {',
					"\tconst double = (input: number): number => input * 2;",
					"\tassert.equal(double(1), 2);",
					"});",
				),
				"src/function-expression.ts": lineListOf(
					"export const run = (value: number): number[] => {",
					"\tconst count = function* (): Generator<number> {",
					"\t\tyield value;",
					"\t};",
					"\treturn [...count()];",
					"};",
				),
				"src/default.ts": lineListOf(
					"export default function (value: number): number {",
					"\tconst double = (input: number): number => input * 2;",
					"\treturn double(value);",
					"}",
				),
				"src/getter.ts": valueFunctionOf(
					"const holder = {",
					"\tget double(): number {",
					"\t\treturn value * 2;",
					"\t},",
					"};",
					"return holder.double;",
				),
				"src/setter.ts": valueFunctionOf(
					"const holder = {",
					"\ttotal: 0,",
					"\tset step(input: number) {",
					"\t\tthis.total += input;",
					"\t},",
					"};",
					"holder.step = value;",
					"return holder.total;",
				),
				"src/class-method.ts": boxFunctionOf(
					"grow(step: number): number {",
					"\treturn width + step;",
					"}",
				),
				"src/class-constructor.ts": boxFunctionOf(
					"constructor() {",
					"\tthis.width = width;",
					"}",
					"width: number;",
				),
				"src/class-getter.ts": boxFunctionOf(
					"get double(): number {",
					"\treturn width * 2;",
					"}",
				),
				"src/class-setter.ts": boxFunctionOf(
					"set step(value: number) {",
					"\tthis.total = width + value;",
					"}",
					"total = 0;",
				),
				"src/class-static-block.ts": boxFunctionOf(
					"static {",
					"\tBox.width = width;",
					"}",
					"static width = 0;",
					"height = 0;",
				),
			}),
		);
		const classMemberPlaceList = [
			"src/class-method.ts:3:3",
			"src/class-constructor.ts:3:3",
			"src/class-getter.ts:3:3",
			"src/class-setter.ts:3:3",
			"src/class-static-block.ts:3:3",
		];
		for (const place of classMemberPlaceList) {
			assert.ok(result.output.includes(`${place} plugin`), result.output);
		}
	});
});

describe("function parameter", { concurrency: true }, () => {
	test("happy case: accepts a rule table, promise resolvers kept in a record, a port interface in a params type, and a function passed to a call", async () => {
		accept(
			await gate({
				"src/rule.ts": lineListOf(
					"type Rule = (value: number) => string | undefined;",
					"",
					'const positive: Rule = (value) => (value > 0 ? undefined : "not_positive");',
					"",
					"const ruleList: Rule[] = [positive];",
					"",
					"export const reasonListOf = (value: number): string[] =>",
					"\truleList.flatMap((rule) => rule(value) ?? []);",
				),
				"src/pending.ts": lineListOf(
					"interface Pending {",
					"\tresolve: (value: number) => void;",
					"\treject: (reason: unknown) => void;",
					"}",
					"",
					"const pendingList: Pending[] = [];",
					"",
					"export const wait = (): Promise<number> =>",
					"\tnew Promise<number>((resolve, reject) => {",
					"\t\tpendingList.push({ resolve, reject });",
					"\t});",
					"",
					"export const settle = (value: number): void => {",
					"\tpendingList.shift()?.resolve(value);",
					"};",
				),
				"src/port.ts": lineListOf(
					"export interface Scanner {",
					"\tscan(text: string): string[];",
					"}",
					"",
					"export interface ScanParams {",
					"\tscanner: Scanner;",
					"\ttext: string;",
					"}",
					"",
					"export const scanOf = (params: ScanParams): string[] =>",
					"\tparams.scanner.scan(params.text);",
				),
				"src/call.ts": lineListOf(
					"export const doubleListOf = (valueList: number[]): number[] =>",
					"\tvalueList.map((value: number) => value * 2);",
					"",
					"export const later = (): Promise<number> =>",
					"\tnew Promise((settle: (value: number) => void) => {",
					"\t\tsettle(1);",
					"\t});",
				),
			}),
		);
	});

	test("edge case: refuses a function in a params type, in a params schema and as a parameter, through a function type and through an alias of the same file", async () => {
		await refuseEach([
			...refusalListOf(functionFieldReason, {
				"src/params-field.ts": lineListOf(
					"export interface FieldParams {",
					"\tdone: () => void;",
					"}",
				),
				"src/params-alias.ts": lineListOf(
					"type Done = (() => void) | undefined;",
					"",
					"export interface AliasParams {",
					"\tdone: Done;",
					"}",
				),
				"src/params-method.ts": lineListOf(
					"export interface MethodParams {",
					"\tdone(): void;",
					"}",
				),
			}),
			...refusalListOf(functionSchemaReason, {
				"src/params-schema.ts": lineListOf(
					'import { z } from "zod";',
					"",
					"export const SchemaParams = z.object({",
					"\tdone: z.custom<() => void>(),",
					"});",
				),
			}),
			...refusalListOf(functionParameterReason, {
				"src/parameter.ts": lineListOf(
					"export const run = (work: () => void): void => {",
					"\twork();",
					"};",
				),
				"src/parameter-alias.ts": lineListOf(
					"type Work = () => void;",
					"",
					"type Job = Work;",
					"",
					"export const run = (job: Job): void => {",
					"\tjob();",
					"};",
				),
				"src/parameter-union.ts": lineListOf(
					"export const run = (work: (() => void) | undefined): void => {",
					"\twork?.();",
					"};",
				),
				"src/parameter-method.ts": lineListOf(
					"export class Runner {",
					"\trun(work: () => void): void {",
					"\t\twork();",
					"\t}",
					"}",
				),
				"src/parameter-type.ts":
					"export type Wrap = (work: () => void) => void;\n",
			}),
		]);
	});
});
