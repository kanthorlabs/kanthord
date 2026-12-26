import assert from "node:assert/strict";
import { test } from "node:test";
import { listPluginRefusal } from "./support/refusal.ts";
import { runStaticCheck } from "./support/repository.ts";

const writeText = (lineList: string[]) => `${lineList.join("\n")}\n`;

const listBoundary = (textByFile: Record<string, string>) => {
	const result = runStaticCheck(textByFile);
	return listPluginRefusal(result.output).filter((refusal) =>
		refusal.endsWith(" boundaries"),
	);
};

const placeEach = (file: string, lineList: string[]) =>
	lineList.map((_, index) => `${file}:${index + 1} boundaries`).sort();

const stringList = [
	'export const first = "require";',
	"export const second = 'getBuiltinModule';",
	"export const third = `require`;",
	"export const fourth = `getBuiltinModule`;",
	'export const fifth = Reflect.get(process, "getBuiltinModule")("node:fs");',
	'export const sixth = ("getBuiltin" + "Module") as "getBuiltinModule";',
	'export type Seventh = "require";',
	"export type Eighth = `getBuiltinModule`;",
	'export type Ninth = NodeJS.Process["getBuiltinModule"];',
	'export const tenth = ["require"];',
	'export const eleventh = String("require");',
	"export const twelfth = process[`getBuiltinModule`];",
	'export const thirteenth = process[("getBuiltinModule")]("node:fs");',
	"export const fourteenth = String.raw`require`;",
];

test("accepts the same lines in checks/, and other strings in src/", () => {
	assert.deepEqual(
		listBoundary({
			"checks/outside.ts": writeText(stringList),
			"src/other.ts": writeText([
				'export const first = "required";',
				"export const second = `getBuiltinModule of process`;",
				'export const third = "getBuiltin" + "Module";',
				`export const fourth = \`require\${""}\`;`,
				'export type Fifth = "Require";',
			]),
		}),
		[],
	);
});

test("edge: refuses the name of a loader as a value and as a type", () => {
	assert.deepEqual(
		listBoundary({ "src/string.ts": writeText(stringList) }),
		placeEach("src/string.ts", stringList),
	);
});

test("edge: judges the key of a direct call as before", () => {
	const allowedList = [
		'export const first = process["getBuiltinModule"]("node:path");',
		'export const second = module["require"]("node:path");',
	];
	const refusedList = [
		'export const first = process["getBuiltinModule"]("node:fs");',
		'export const second = module["require"]("node:fs");',
	];
	assert.deepEqual(
		listBoundary({
			"src/allowed.ts": writeText(allowedList),
			"src/refused.ts": writeText(refusedList),
		}),
		placeEach("src/refused.ts", refusedList),
	);
});
