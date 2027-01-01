import assert from "node:assert/strict";
import { test } from "node:test";
import { listPluginRefusal } from "./support/refusal.ts";
import { runStaticCheck } from "./support/repository.ts";

const writeText = (lineList: string[]) => `${lineList.join("\n")}\n`;

const listRefusal = async (textByFile: Record<string, string>) => {
	const result = await runStaticCheck(textByFile);
	assert.equal(result.status, 1, result.output);
	return listPluginRefusal(result.output);
};

const placeEach = (place: string, lineList: string[]) =>
	lineList.flatMap((_, index) => [
		`${place}:${index + 1} blocking`,
		`${place}:${index + 1} boundaries`,
		`${place}:${index + 1} boundaries`,
	]);

test("accepts a member whose name only starts with require", async () => {
	const textByFile = writeText([
		'const record = { required: "node:fs" };',
		"",
		"export const first = record.required;",
	]);
	const result = await runStaticCheck({
		"src/store/file.ts": textByFile,
		"checks/outside.ts": textByFile,
	});
	assert.equal(result.status, 0, result.output);
});

test("edge: judges every form of a member require like require", async () => {
	const lineList = [
		'export const first = module.require("node:fs");',
		'export const second = module?.require("fs");',
		'export const third = (module.require as NodeJS.Require)("node:fs");',
		'export const fourth = process.mainModule?.require("node:fs");',
		'export const fifth = other.deep.require("node:fs");',
	];
	const keyList = ['export const sixth = module["require"]("node:fs");'];
	assert.deepEqual(
		await listRefusal({
			"src/member.ts": writeText(lineList),
			"src/common.cts": writeText(lineList),
			"src/key.ts": writeText(keyList),
			"checks/outside.ts": writeText(lineList),
		}),
		[
			...lineList.flatMap((_, index) => [
				`checks/outside.ts:${index + 1} blocking`,
				`checks/outside.ts:${index + 1} boundaries`,
			]),
			...placeEach("src/member.ts", lineList),
			...placeEach("src/common.cts", lineList),
			...placeEach("src/key.ts", keyList),
		].sort(),
	);
});

test("edge: refuses a name of a member require that is not a plain string", async () => {
	const lineList = [
		'const name = "node:path";',
		"export const first = module.require(name);",
		"export const second = module.require(`node:path`);",
		'export const third = module.require("node:" + "path");',
		"export const fourth = module.require();",
	];
	assert.deepEqual(
		await listRefusal({ "src/plain.ts": writeText(lineList) }),
		[2, 2, 3, 3, 4, 4, 5, 5].map((line) => `src/plain.ts:${line} boundaries`),
	);
});
