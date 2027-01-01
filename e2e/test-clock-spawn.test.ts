import assert from "node:assert/strict";
import { test } from "node:test";
import { childLimit } from "./support/limit.ts";
import { listPluginRefusal } from "./support/refusal.ts";
import { runStaticCheck } from "./support/repository.ts";

const nameList = ["spawnSync", "execFileSync", "execSync"];

const fileList = ["e2e/support/run.ts", "src/run.test.ts"];

const caseList = fileList.flatMap((file) =>
	nameList.map((name) => ({ file, name })),
);

const writeFile = (lineList: string[]) => `${lineList.join("\n")}\n`;

const listClock = (textByFile: Record<string, string>) => {
	const result = runStaticCheck(textByFile);
	assert.equal(result.status, 1, result.output);
	return listPluginRefusal(result.output).filter((refusal) =>
		refusal.endsWith(" test-clock"),
	);
};

test("accepts a call with a timeout in an object, spawn and an import of a type", () => {
	const result = runStaticCheck({
		"e2e/support/run.ts": writeFile([
			"import {",
			"	type ExecSyncOptions,",
			"	execFileSync,",
			"	execSync,",
			"	type SpawnSyncReturns,",
			"	spawn,",
			"	spawnSync,",
			"	spawnSync as start,",
			'} from "node:child_process";',
			"",
			"const baseOption: ExecSyncOptions = {};",
			"const timeout = 1000;",
			"",
			"export const run = () => [",
			'	spawnSync("node", [], { timeout: 1000 }),',
			'	spawnSync("node", { ...baseOption, timeout }),',
			'	execFileSync("node", [], { timeout, ...baseOption }),',
			'	execFileSync("node", { timeout: 1000 }),',
			'	execSync("node", { timeout: 1000 } satisfies ExecSyncOptions),',
			'	start("node", [], { timeout: 1000 }),',
			'	spawn("node", [], { timeout: 1000 }),',
			"];",
			"",
			"export type Result = SpawnSyncReturns<string>;",
			"",
			"export type Started = ReturnType<typeof spawnSync>;",
		]),
	});
	assert.equal(result.status, 0, result.output);
});

test("edge: refuses each call without a timeout in an object of the call", () => {
	for (const { file, name } of caseList) {
		const headList = [
			`import { ${name} } from "node:child_process";`,
			`import { ${name} as other } from "child_process";`,
			`const options = { timeout: ${childLimit} };`,
		];
		const lineList = [
			`export const first = () => ${name}("node");`,
			`export const second = () => ${name}("node", { cwd: "." });`,
			`export const third = () => ${name}("node", options);`,
			`export const fourth = () => other("node", []);`,
		];
		assert.deepEqual(
			listClock({ [file]: writeFile([...headList, ...lineList]) }),
			lineList
				.map((_, index) => `${file}:${headList.length + index + 1} test-clock`)
				.sort(),
		);
	}
});
