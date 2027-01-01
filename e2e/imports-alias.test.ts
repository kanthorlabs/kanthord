import assert from "node:assert/strict";
import { test } from "node:test";
import { listPluginRefusal } from "./support/refusal.ts";
import { runStaticCheck } from "./support/repository.ts";

const folderList = ["src", "checks", "e2e/support"];

const source = [
	'export const size = () => "a";',
	"const tool = { size };",
	"export default tool;",
	"",
].join("\n");

const importList = [
	'import * as space from "./source.ts";',
	'import tool, { size as measure, size } from "./source.ts";',
];

const writeFile = (lineList: string[]) => `${lineList.join("\n")}\n`;

const writeEach = (text: string) =>
	Object.fromEntries(
		folderList.flatMap((folder) => [
			[`${folder}/source.ts`, source],
			[`${folder}/use.ts`, text],
		]),
	);

const assertRefused = async (lineList: string[]) => {
	const result = await runStaticCheck(writeEach(writeFile(lineList)));
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(
		listPluginRefusal(result.output).filter((refusal) =>
			refusal.endsWith(" imports"),
		),
		folderList
			.flatMap((folder) =>
				lineList
					.slice(importList.length)
					.map(
						(_, index) =>
							`${folder}/use.ts:${importList.length + index + 1} imports`,
					),
			)
			.sort(),
		result.output,
	);
};

test("accepts another name in the import, and every other use of an imported name", async () => {
	const result = await runStaticCheck(
		writeEach(
			writeFile([
				...importList,
				"",
				"export const called = size();",
				"export const renamed = measure();",
				"export const member = tool.size;",
				"export const spaced = space.size;",
				"export const { size: taken } = space;",
				"export const held = [tool, space, size, measure];",
				"export const kept = { tool, space, size };",
				"export const given = String(size);",
				"",
				"const local = () => 1;",
				"export const again = local;",
				"export let later = again;",
				"later = local;",
				"",
				"export const shadowed = () => {",
				'\tconst size = "a";',
				"\tconst text = size;",
				"\treturn text;",
				"};",
				"",
				"const box = { size };",
				"box.size = size;",
				'let total = "";',
				"total += size;",
				"export const result = [box, total];",
			]),
		),
	);
	assert.equal(result.status, 0, result.output);
});

test("edge: refuses each import as the whole value of a variable", async () => {
	await assertRefused([
		...importList,
		"const first = tool;",
		"const second = space;",
		"export const third = size;",
		"let fourth = measure;",
		"var fifth = size;",
		"const sixth = (size);",
		"const seventh = size as unknown;",
		"const eighth = size satisfies unknown;",
		"const ninth = size!;",
		"const tenth = ((tool as unknown)!);",
		"const one = 1, other = space;",
	]);
});

test("edge: refuses each import as the right side of an assignment", async () => {
	await assertRefused([
		...importList,
		"run = tool;",
		"run = space;",
		"run = size;",
		"run = measure;",
		"run = (size);",
		"run = size as unknown;",
		"run = size satisfies unknown;",
		"run = size!;",
		"(run) = size;",
		"run ??= size;",
		"run ||= size;",
		"run &&= size;",
	]);
});
