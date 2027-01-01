import assert from "node:assert/strict";
import { test } from "node:test";
import { childLimit } from "./support/limit.ts";
import { listPluginRefusal } from "./support/refusal.ts";
import { runStaticCheck } from "./support/repository.ts";

const moduleList = ["node:child_process", "child_process"];

const writeFile = (lineList: string[]) => `${lineList.join("\n")}\n`;

const listClock = async (textByFile: Record<string, string>) => {
	const result = await runStaticCheck(textByFile);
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

const listCallForm = (name: string) => [
	`export const first = require("${name}");`,
	`export const second = process.getBuiltinModule("${name}");`,
	`export const third = import("${name}");`,
];

const listExportForm = (name: string) => [
	`export * from "${name}";`,
	`export * as fourth from "${name}";`,
	`export { spawnSync } from "${name}";`,
];

test("accepts a named import, and gives a command a limit below the one of a test", async () => {
	assert.equal(childLimit, 50_000);
	const result = await runStaticCheck({
		"e2e/support/process/run.ts": writeFile([
			'import { spawn } from "node:child_process";',
			"",
			"export const run = () => [",
			'	spawn("node", { timeout: 1000 }),',
			'	spawn("node", [], { timeout: 1000 }),',
			"];",
		]),
	});
	assert.equal(result.status, 0, result.output);
});

test("edge: refuses every form of the module that is no named import", async () => {
	const formList = moduleList.flatMap((name) => [
		listImportForm(name),
		listCallForm(name),
		listExportForm(name),
	]);
	for (const lineList of formList) {
		const file = "e2e/support/form.ts";
		assert.deepEqual(
			await listClock({ [file]: writeFile(lineList) }),
			placeEach(file, lineList),
		);
	}
});

test("edge: refuses a use of a blocking call that is no direct call", async () => {
	const caseList = ["spawnSync", "execFileSync", "execSync"].map((name) => ({
		file: `e2e/support/${name}.ts`,
		headList: [`import { ${name} } from "node:child_process";`],
		useList: [
			`export const ${name}Value = ${name};`,
			`export const ${name}Argument = () => String(${name});`,
			`export const ${name}Called = () => ${name}.call(null, "node", { timeout: 1 });`,
			`export const ${name}Member = { ${name} };`,
			`export { ${name} as ${name}Again };`,
		],
	}));
	assert.deepEqual(
		await listClock(
			Object.fromEntries(
				caseList.map(({ file, headList, useList }) => [
					file,
					writeFile([...headList, ...useList]),
				]),
			),
		),
		caseList
			.flatMap(({ file, useList }) =>
				useList.map((_, index) => `${file}:${index + 2} test-clock`),
			)
			.sort(),
	);
});
