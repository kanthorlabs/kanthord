import assert from "node:assert/strict";
import { test } from "node:test";
import { childLimit } from "./support/limit.ts";
import { listPluginRefusal } from "./support/refusal.ts";
import { runStaticCheck } from "./support/repository.ts";

const moduleList = ["node:child_process", "child_process"];

const writeFile = (lineList: string[]) => `${lineList.join("\n")}\n`;

const listClock = (textByFile: Record<string, string>) => {
	const result = runStaticCheck(textByFile);
	assert.equal(result.status, 1, result.output);
	return listPluginRefusal(result.output).filter((refusal) =>
		refusal.endsWith(" test-clock"),
	);
};

const placeEach = (file: string, lineList: string[]) =>
	lineList.map((_, index) => `${file}:${index + 1} test-clock`).sort();

const listImportForm = (name: string) => [
	`import * as first from "${name}";`,
	`import second from "${name}";`,
	`import third, { spawn } from "${name}";`,
	`import { default as fourth } from "${name}";`,
	`import fifth = require("${name}");`,
];

const listReachForm = (name: string) => [
	`export const first = require("${name}");`,
	`export const second = process.getBuiltinModule("${name}");`,
	`export const third = import("${name}");`,
	`export * from "${name}";`,
	`export * as fourth from "${name}";`,
	`export { spawnSync } from "${name}";`,
];

test("accepts a named import, and gives a command a limit below the one of a test", () => {
	assert.equal(childLimit, 50_000);
	const result = runStaticCheck({
		"e2e/support/run.ts": writeFile([
			'import { spawn, spawnSync } from "node:child_process";',
			"",
			"export const run = () => [",
			'	spawn("node", { timeout: 1000 }),',
			'	spawnSync("node", [], { timeout: 1000 }),',
			"];",
		]),
	});
	assert.equal(result.status, 0, result.output);
});

test("edge: refuses every form of the module that is no named import", () => {
	const formList = moduleList.flatMap((name) => [
		listImportForm(name),
		listReachForm(name),
	]);
	for (const lineList of formList) {
		const file = "e2e/support/form.ts";
		assert.deepEqual(
			listClock({ [file]: writeFile(lineList) }),
			placeEach(file, lineList),
		);
	}
});

test("edge: refuses a use of a blocking call that is no direct call", () => {
	const useList = ["spawnSync", "execFileSync", "execSync"].flatMap((name) => [
		`export const ${name}Value = ${name};`,
		`export const ${name}Argument = () => String(${name});`,
		`export const ${name}Called = () => ${name}.call(null, "node", { timeout: 1 });`,
		`export const ${name}Member = { ${name} };`,
		`export { ${name} as ${name}Again };`,
	]);
	const headList = [
		'import { execFileSync, execSync, spawnSync } from "node:child_process";',
	];
	assert.deepEqual(
		listClock({ "e2e/support/use.ts": writeFile([...headList, ...useList]) }),
		useList
			.map((_, index) => `e2e/support/use.ts:${index + 2} test-clock`)
			.sort(),
	);
});
