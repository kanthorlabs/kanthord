import assert from "node:assert/strict";
import { test } from "node:test";
import { listPluginRefusal } from "./support/refusal.ts";
import { runStaticCheck } from "./support/repository.ts";

const nap = ["sl", "eep"].join("");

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

test("accepts waiting for an event, and the limit of a command", async () => {
	const result = await runStaticCheck({
		"e2e/support/process/event.ts": writeFile([
			'import { spawn } from "node:child_process";',
			'import { once } from "node:events";',
			"",
			'export const run = () => spawn("node", [], { timeout: 1000 });',
			"export const waiting = once(process.stdin, String(Atomics.waitAsync));",
			`export const text = "a${nap} and ${nap}y, or a ${nap} in prose";`,
		]),
		"e2e/event.test.ts": writeFile([
			'import { test } from "node:test";',
			"",
			`test("waits for the end of a ${nap}er", async () => {});`,
		]),
		"checks/outside.ts": writeFile([
			`export const command = "${nap} 1";`,
			"export const timer = setTimeout;",
		]),
	});
	assert.equal(result.status, 0, result.output);
});

test("edge: refuses every timer, in e2e/ and in a test", async () => {
	const lineList = [
		"export const first = () => setTimeout(() => {}, 1);",
		"export const second = () => setInterval(() => {}, 1);",
		"export const third = globalThis.setTimeout;",
		'export const fourth = globalThis["setInterval"];',
		"export const { setTimeout: fifth } = globalThis;",
		"export const seventh = AbortSignal.timeout(1);",
		"export const eighth = globalThis.AbortSignal.timeout;",
		"export const { timeout: ninth } = AbortSignal;",
		"export const tenth = Atomics.wait;",
		'export const eleventh = Atomics["wait"];',
		"export const { wait } = Atomics;",
	];
	const moduleLineList = [
		'export * from "node:timers";',
		'export * from "timers/promises";',
		'export const sixth = import("node:timers/promises");',
	];
	assert.deepEqual(
		await listClock({
			"e2e/support/case.ts": writeFile(lineList),
			"e2e/support/module.ts": writeFile(moduleLineList),
			"src/module.test.ts": writeFile(moduleLineList),
			"src/store.test.ts": writeFile(lineList),
		}),
		[
			...placeEach("e2e/support/case.ts", lineList),
			...placeEach("e2e/support/module.ts", moduleLineList),
			...placeEach("src/module.test.ts", moduleLineList),
			...placeEach("src/store.test.ts", lineList),
		],
	);
});

test("edge: refuses a sleep command", async () => {
	const lineList = [
		`export const first = "${nap}";`,
		`export const second = "${nap} 1";`,
		`export const third = "/bin/${nap}";`,
		`export const fourth = "true && ${nap} 1";`,
		`export const fifth = "while true; do ${nap} 0.1; done";`,
		`export const sixth = "echo\\n${nap} infinity";`,
		`export const seventh = \`${nap} \${1}\`;`,
		`export const eighth = \`\${1}; ${nap} .5\`;`,
		`export const ninth = 'sh -c "${nap} $DELAY"';`,
	];
	assert.deepEqual(
		await listClock({ "e2e/support/case.ts": writeFile(lineList) }),
		placeEach("e2e/support/case.ts", lineList),
	);
});

test("edge: refuses the timeout of a single test", async () => {
	const textByFile = Object.fromEntries(
		["{ timeout: 1 }", '{ "timeout": 1 }', "{ timeout }"].map(
			(option, index) => [
				`e2e/limit-${index}.test.ts`,
				writeFile([
					'import { test } from "node:test";',
					"const timeout = 1;",
					`test("reads", ${option}, () => timeout);`,
				]),
			],
		),
	);
	assert.deepEqual(
		await listClock(textByFile),
		Object.keys(textByFile)
			.map((file) => `${file}:3 test-clock`)
			.sort(),
	);
});
