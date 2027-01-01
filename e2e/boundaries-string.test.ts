import assert from "node:assert/strict";
import { test } from "node:test";
import { listPluginRefusal } from "./support/refusal.ts";
import { runStaticCheck } from "./support/repository.ts";

const writeText = (lineList: string[]) => `${lineList.join("\n")}\n`;

const listBoundary = async (textByFile: Record<string, string>) => {
	const result = await runStaticCheck(textByFile);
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

test("accepts other strings in src/ and in checks/", async () => {
	const text = writeText([
		'export const first = "required";',
		"export const second = `getBuiltinModule of process`;",
		'export const third = "getBuiltin" + "Module";',
		`export const fourth = \`require\${""}\`;`,
		'export type Fifth = "Require";',
	]);
	assert.deepEqual(
		await listBoundary({ "checks/outside.ts": text, "src/other.ts": text }),
		[],
	);
});

test("edge: refuses the name of a loader as a value and as a type", async () => {
	assert.deepEqual(
		await listBoundary({
			"checks/outside.ts": writeText(stringList),
			"src/string.ts": writeText(stringList),
		}),
		[
			...placeEach("checks/outside.ts", stringList),
			...placeEach("src/string.ts", stringList),
		],
	);
});

test("edge: refuses the name of a loader as the key of a direct call", async () => {
	const pathList = [
		'export const first = process["getBuiltinModule"]("node:path");',
		'export const second = module["require"]("node:path");',
	];
	const fileList = [
		'export const first = process["getBuiltinModule"]("node:fs");',
		'export const second = module["require"]("node:fs");',
	];
	assert.deepEqual(
		await listBoundary({
			"src/path.ts": writeText(pathList),
			"src/file.ts": writeText(fileList),
		}),
		[
			...placeEach("src/file.ts", fileList),
			...placeEach("src/file.ts", fileList),
			...placeEach("src/path.ts", pathList),
		].sort(),
	);
});
