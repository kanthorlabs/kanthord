import assert from "node:assert/strict";
import { test } from "node:test";
import { listPluginRefusal } from "./support/refusal.ts";
import { runStaticCheck } from "./support/repository.ts";

const value = "export const value = 1;\n";

const listBoundary = (output: string) =>
	listPluginRefusal(output).filter((refusal) =>
		refusal.endsWith(" boundaries"),
	);

test("accepts an import inside src/, and package.json in src/command.ts", async () => {
	const result = await runStaticCheck({
		"src/value.ts": value,
		"src/command.ts": [
			'import manifest from "../package.json" with { type: "json" };',
			"",
			"export const version = manifest.version;",
			"",
		].join("\n"),
		"src/store/near.ts": value,
		"src/store/file.ts": [
			'import { value as first } from "../../src/value.ts";',
			'import { value as second } from "../git/../value.ts";',
			'import { value as third } from "../value.ts";',
			'import { value as fourth } from "./near.ts";',
			"",
			"export const valueList = [first, second, third, fourth];",
			'export const later = import("../value.ts");',
			"",
		].join("\n"),
		"e2e/support/value.ts": value,
		"checks/outside.ts": 'import "../e2e/support/value.ts";\n',
	});
	assert.equal(result.status, 0, result.output);
});

test("edge: refuses every form of an import that leaves src/", async () => {
	const lineList = [
		'import "../checks/file-list.ts";',
		'import type * as first from "../e2e/support/value.ts";',
		'export * from "./../checks/file-list.ts";',
		'export const second = import("../e2e/support/value.ts");',
		'export const third = require("../checks/file-list.ts");',
		'type Fourth = typeof import("../checks/file-list.ts");',
		'export * from "./store/../../checks/file-list.ts";',
		'export * from "../../src/value.ts";',
		'export * from "..";',
		'export * from "/checks/file-list.ts";',
		'export * from "file:///checks/file-list.ts";',
	];
	const result = await runStaticCheck({
		"src/leaving.ts": `${lineList.join("\n")}\n`,
		"e2e/support/value.ts": value,
	});
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(
		listBoundary(result.output),
		[
			...lineList.map((_, index) => `src/leaving.ts:${index + 1} boundaries`),
			"src/leaving.ts:5 boundaries",
		].sort(),
		result.output,
	);
});

test("edge: refuses package.json outside src/command.ts", async () => {
	const manifest =
		'export { default } from "../package.json" with { type: "json" };\n';
	const deeper =
		'export { default } from "../../package.json" with { type: "json" };\n';
	const result = await runStaticCheck({
		"src/other.ts": manifest,
		"src/store/command.ts": deeper,
		"src/command.ts": 'export * from "../tsconfig.json";\n',
	});
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(
		listBoundary(result.output),
		[
			"src/command.ts:1 boundaries",
			"src/other.ts:1 boundaries",
			"src/store/command.ts:1 boundaries",
		],
		result.output,
	);
});
