import assert from "node:assert/strict";
import { test } from "node:test";
import { listScriptRefusal } from "./support/refusal.ts";
import { runStaticCheck } from "./support/repository.ts";

const suppressionList = [
	["biome", "ignore"],
	["@ts", "ignore"],
	["@ts", "expect", "error"],
	["@ts", "nocheck"],
	["eslint", "disable"],
].map((partList) => partList.join("-"));

test("accepts code without a suppression, and a text that names one", async () => {
	const result = await runStaticCheck({
		"src/count.ts": "export const count = 1;\n",
		"guide.md": `Never write ${suppressionList.join(" or ")}.\n`,
	});
	assert.equal(result.status, 0, result.output);
});

test("edge: refuses each suppression, in a comment and in a string", async () => {
	const result = await runStaticCheck(
		Object.fromEntries(
			suppressionList.flatMap((suppression, index) => [
				[
					`src/comment-${index}.ts`,
					`export const one = 1;\n// ${suppression}\n`,
				],
				[`src/text-${index}.ts`, `export const text = "${suppression}";\n`],
			]),
		),
	);
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(
		listScriptRefusal(result.output, "suppressions"),
		suppressionList
			.flatMap((_, index) => [
				`src/comment-${index}.ts:2`,
				`src/text-${index}.ts:1`,
			])
			.sort(),
		result.output,
	);
});

test("edge: looks at every kind of code file, also in the temporary runner, and at no ignored file", async () => {
	const text = `export const text = "${suppressionList[0]}";\n`;
	const fileList = [
		".agents/skills/kanthord/scripts/run.ts",
		"src/a.cjs",
		"src/a.cts",
		"src/a.js",
		"src/a.mjs",
		"src/a.mts",
	];
	const result = await runStaticCheck({
		...Object.fromEntries(fileList.map((file) => [file, text])),
		".gitignore": "built/\n",
		"built/run.ts": text,
	});
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(
		listScriptRefusal(result.output, "suppressions"),
		fileList.map((file) => `${file}:1`),
		result.output,
	);
});
