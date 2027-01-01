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

const listClock = async (textByFile: Record<string, string>) => {
	const result = await runStaticCheck(textByFile);
	assert.equal(result.status, 1, result.output);
	return listPluginRefusal(result.output).filter((refusal) =>
		refusal.endsWith(" test-clock"),
	);
};

test("accepts a call with a timeout in an object, spawn and an import of a type", async () => {
	const result = await runStaticCheck({
		"e2e/support/process/run.ts": writeFile([
			"import {",
			"	type SpawnOptions,",
			"	type SpawnSyncReturns,",
			"	spawn,",
			"	spawn as start,",
			'} from "node:child_process";',
			"",
			"const baseOption: SpawnOptions = {};",
			"const timeout = 1000;",
			"",
			"export const run = () => [",
			'	spawn("node", [], { timeout: 1000 }),',
			'	spawn("node", { ...baseOption, timeout }),',
			'	spawn("node", [], { timeout, ...baseOption }),',
			'	spawn("node", { timeout: 1000 }),',
			'	spawn("node", { timeout: 1000 } satisfies SpawnOptions),',
			'	start("node", [], { timeout: 1000 }),',
			"];",
			"",
			"export type Result = SpawnSyncReturns<string>;",
			"",
			"export type Started = ReturnType<typeof spawn>;",
		]),
	});
	assert.equal(result.status, 0, result.output);
});

test("edge: refuses each call without a timeout in an object of the call", async () => {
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
			await listClock({ [file]: writeFile([...headList, ...lineList]) }),
			lineList
				.map((_, index) => `${file}:${headList.length + index + 1} test-clock`)
				.sort(),
		);
	}
});
