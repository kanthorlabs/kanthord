import assert from "node:assert/strict";
import { test } from "node:test";
import { listPluginRefusal } from "./support/refusal.ts";
import { runStaticCheck } from "./support/repository.ts";

const nameList = ["exec", "execFile", "fork", "spawn"];

const writeFile = (lineList: string[]) => `${lineList.join("\n")}\n`;

const listClock = async (textByFile: Record<string, string>) => {
	const result = await runStaticCheck(textByFile);
	assert.equal(result.status, 1, result.output);
	return listPluginRefusal(result.output).filter((refusal) =>
		refusal.endsWith(" test-clock"),
	);
};

const assertEachRefused = async (
	headList: string[],
	lineListByName: Record<string, string[]>,
) => {
	const caseList = Object.entries(lineListByName).flatMap(
		([name, lineList]) => {
			const importList = [`import { ${name} } from "node:child_process";`];
			const startList = [...importList, ...headList];
			return [`e2e/support/${name}.ts`, `src/${name}.test.ts`].map((file) => ({
				file,
				text: writeFile([...startList, ...lineList]),
				placeList: lineList.map(
					(_, index) => `${file}:${startList.length + index + 1} test-clock`,
				),
			}));
		},
	);
	assert.deepEqual(
		await listClock(
			Object.fromEntries(caseList.map((one) => [one.file, one.text])),
		),
		caseList.flatMap((one) => one.placeList).sort(),
	);
};

test("accepts a call with a timeout in an object of the call, also next to a spread", async () => {
	const result = await runStaticCheck({
		"e2e/support/process/run.ts": writeFile([
			`import { ${nameList.join(", ")} } from "node:child_process";`,
			"",
			"const option = {};",
			"const timeout = 1000;",
			"",
			"export const run = () => [",
			'	spawn("node", [], { timeout: 1000 }),',
			'	spawn("node", { ...option, timeout }),',
			'	execFile("node", [], { timeout, ...option }),',
			'	execFile("node", { timeout: 1000 }),',
			'	exec("node", { timeout: 1000 }),',
			'	exec("node", { ...option, timeout }),',
			'	fork("run.js", [], { timeout: 1000 }),',
			'	fork("run.js", { ...option, timeout }),',
			"];",
		]),
	});
	assert.equal(result.status, 0, result.output);
});

test("edge: refuses each call without a timeout in an object of the call", async () => {
	await assertEachRefused(
		["const option = { timeout: 1000 };"],
		Object.fromEntries(
			nameList.map((name) => [
				name,
				[
					`export const first = () => ${name}("node");`,
					`export const second = () => ${name}("node", { cwd: "." });`,
					`export const third = () => ${name}("node", option);`,
				],
			]),
		),
	);
});

test("edge: refuses a use that is no direct call", async () => {
	await assertEachRefused(
		['import { promisify } from "node:util";'],
		Object.fromEntries(
			nameList.map((name) => [
				name,
				[
					`export const first = ${name};`,
					`export const second = () => String(${name});`,
					`export const third = () => ${name}.call(null, "node", { timeout: 1 });`,
					`export const fourth = promisify(${name});`,
				],
			]),
		),
	);
});
