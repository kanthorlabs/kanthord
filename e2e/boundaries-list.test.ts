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

const listImport = (name: string) =>
	writeText([
		`import { builtinModules } from "${name}";`,
		"",
		"export const toolList = [builtinModules];",
	]);

const caseLine = 'test("reads", () => {});';

test("accepts a test file that imports only builtinModules of node:module", async () => {
	const result = await runStaticCheck({
		"e2e/list.test.ts": writeText([
			'import { builtinModules as moduleList } from "node:module";',
			'import { test } from "node:test";',
			"",
			"export const toolList = [moduleList];",
			"",
			caseLine,
		]),
	});
	assert.equal(result.status, 0, result.output);
});

test("edge: refuses the same import in a file that is no test file", async () => {
	assert.deepEqual(
		await listBoundary({
			"checks/list.ts": listImport("node:module"),
			"e2e/support/list.ts": listImport("module"),
			"src/list.ts": listImport("node:module"),
		}),
		[
			"checks/list.ts:1 boundaries",
			"e2e/support/list.ts:1 boundaries",
			"src/list.ts:1 boundaries",
		],
	);
});

test("edge: refuses every other import of node:module in a test file", async () => {
	const lineList = [
		'import { builtinModules, createRequire } from "node:module";',
		'import { createRequire as builtinModules } from "node:module";',
		'import * as first from "node:module";',
		'import second from "node:module";',
		'import third, { builtinModules } from "node:module";',
		'import {} from "node:module";',
		'export { builtinModules } from "node:module";',
		'export const fourth = import("node:module");',
	];
	const textByFile = Object.fromEntries(
		lineList.map((line, index) => [
			`e2e/list-${index}.test.ts`,
			writeText([line, 'import { test } from "node:test";', "", caseLine]),
		]),
	);
	assert.deepEqual(
		await listBoundary(textByFile),
		Object.keys(textByFile).map((file) => `${file}:1 boundaries`),
	);
});
