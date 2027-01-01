import assert from "node:assert/strict";
import { test } from "node:test";
import { listPluginRefusal } from "./support/refusal.ts";
import { runStaticCheck } from "./support/repository.ts";

const folderList = ["src", "checks", "e2e/support"];

const writeFile = (lineList: string[]) => `${lineList.join("\n")}\n`;

const writeEach = (name: string, lineList: string[]) =>
	Object.fromEntries(
		folderList.map((folder) => [`${folder}/${name}.ts`, writeFile(lineList)]),
	);

const placeEach = (name: string, lineList: number[]) =>
	folderList.flatMap((folder) =>
		lineList.map((line) => `${folder}/${name}.ts:${line} imports`),
	);

const listImport = async (textByFile: Record<string, string>) => {
	const result = await runStaticCheck(textByFile);
	assert.equal(result.status, 1, result.output);
	return listPluginRefusal(result.output).filter((refusal) =>
		refusal.endsWith(" imports"),
	);
};

test("accepts an export of a value that the file declares", async () => {
	const result = await runStaticCheck(
		writeEach("own", [
			'import { join } from "node:path";',
			"",
			'const path = join("a");',
			'type Case = { path: string; join: (typeof join)["length"] };',
			"",
			"export type { Case };",
			"export { path as other, path };",
			"export const called = () => join(path);",
			"export default path;",
		]),
	);
	assert.equal(result.status, 0, result.output);
});

test("edge: refuses an imported name in an export", async () => {
	const textByFile = {
		...writeEach("named", [
			'import { join } from "node:path";',
			"",
			"export { join };",
			"export { join as other };",
			"export default join;",
		]),
		...writeEach("type", [
			'import type { Stats } from "node:fs";',
			'import type { Case } from "./case.ts";',
			"",
			"export type { Case };",
			"export { type Stats as Other };",
		]),
		...writeEach("whole", [
			'import path from "node:path";',
			'import * as space from "node:path";',
			"",
			"export { path, space };",
			"export default (path as unknown);",
		]),
	};
	assert.deepEqual(
		await listImport(textByFile),
		[
			...placeEach("named", [3, 4, 5]),
			...placeEach("type", [4, 5]),
			...placeEach("whole", [4, 4, 5]),
		].sort(),
	);
});

test("edge: refuses every export from another module", async () => {
	const lineList = [
		'export { join } from "node:path";',
		'export * from "node:path";',
		'export * as path from "node:path";',
		'export type { Stats } from "node:fs";',
		'export type * from "node:fs";',
		'export { default } from "node:path";',
	];
	assert.deepEqual(
		await listImport(writeEach("from", lineList)),
		placeEach(
			"from",
			lineList.map((_, index) => index + 1),
		).sort(),
	);
});
