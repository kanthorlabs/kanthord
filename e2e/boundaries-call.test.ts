import assert from "node:assert/strict";
import { test } from "node:test";
import { listPluginRefusal } from "./support/refusal.ts";
import { runStaticCheck } from "./support/repository.ts";

const writeText = (lineList: string[]) => `${lineList.join("\n")}\n`;

const listBoundary = async (textByFile: Record<string, string>) => {
	const result = await runStaticCheck(textByFile);
	assert.equal(result.status, 1, result.output);
	return listPluginRefusal(result.output).filter((refusal) =>
		refusal.endsWith(" boundaries"),
	);
};

const placeEach = (file: string, lineList: string[]) =>
	lineList.map((_, index) => `${file}:${index + 1} boundaries`).sort();

const callList = [
	'export const first = require("node:path");',
	'export const second = process.getBuiltinModule("node:path");',
	'export const third = module.require("node:path");',
];

test("accepts the same module from an import in src/ and in checks/", async () => {
	const text = writeText([
		'import { join } from "node:path";',
		"",
		"export const toolList = [join];",
		'export const later = import("node:path");',
	]);
	const result = await runStaticCheck({
		"checks/outside.ts": text,
		"src/other.ts": text,
	});
	assert.equal(result.status, 0, result.output);
});

test("edge: refuses each call of a loader in src/ and in checks/", async () => {
	assert.deepEqual(
		await listBoundary({
			"checks/outside.ts": writeText(callList),
			"src/other.ts": writeText(callList),
		}),
		[
			...placeEach("checks/outside.ts", callList),
			...placeEach("src/other.ts", callList),
		],
	);
});

test("edge: refuses the require of an import that TypeScript assigns", async () => {
	const lineList = ['import first = require("node:path");'];
	assert.deepEqual(
		await listBoundary({
			"checks/outside.ts": writeText(lineList),
			"src/other.cts": writeText(lineList),
		}),
		[
			...placeEach("checks/outside.ts", lineList),
			...placeEach("src/other.cts", lineList),
		],
	);
});
