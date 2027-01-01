import assert from "node:assert/strict";
import { test } from "node:test";
import { listPluginRefusal } from "./support/refusal.ts";
import { runStaticCheck } from "./support/repository.ts";

const writeFunction = (bodyLineList: string[]) =>
	[
		"const run = (list: number[]) => {",
		...bodyLineList,
		"\treturn list.length;",
		"};",
		"",
		"export const count = run([1]);",
		"",
	].join("\n");

const elseText = writeFunction([
	"\tif (list[0]) {",
	"\t\treturn 1;",
	"\t} else {",
	"\t\tlist.pop();",
	"\t}",
]);

test("accepts an if in a loop, a branch in a nested function and a choice without a branch", async () => {
	const result = await runStaticCheck({
		"lib/run.ts": writeFunction([
			"\tfor (const item of list) {",
			"\t\tif (item > 0) return item;",
			"\t}",
			"\twhile (list.length > 9) if (list.pop()) break;",
			"\tif (list[0]) {",
			"\t\tconst markList = list.map((item) => {",
			"\t\t\tif (item) return 1;",
			"\t\t\treturn 0;",
			"\t\t});",
			"\t\treturn markList.length;",
			"\t}",
			"\tif (list[1]) return list[2] ? list[3] : (list[4] ?? (list[5] && 0));",
		]),
	});
	assert.equal(result.status, 0, result.output);
});

test("edge: refuses an else and an else if", async () => {
	const result = await runStaticCheck({
		"lib/plain.ts": elseText,
		"lib/chain.ts": writeFunction([
			"\tif (list[0]) {",
			"\t\treturn 1;",
			"\t} else if (list[1]) {",
			"\t\treturn 2;",
			"\t}",
		]),
	});
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(
		listPluginRefusal(result.output),
		[
			"lib/chain.ts:4 branches",
			"lib/chain.ts:4 branches",
			"lib/plain.ts:4 branches",
		],
		result.output,
	);
});

test("edge: refuses a branch in a branch of the same function", async () => {
	const result = await runStaticCheck({
		"lib/if-in-if.ts": writeFunction([
			"\tif (list[0]) {",
			"\t\tif (list[1]) return 1;",
			"\t}",
		]),
		"lib/loop-in-if.ts": writeFunction([
			"\tif (list[0]) {",
			"\t\tfor (const item of list) list.push(item);",
			"\t}",
		]),
		"lib/switch-in-loop.ts": writeFunction([
			"\tfor (const item of list) {",
			"\t\tswitch (item) {",
			"\t\t\tdefault:",
			"\t\t\t\treturn 1;",
			"\t\t}",
			"\t}",
		]),
		"lib/loop-in-loop.ts": writeFunction([
			"\tdo {",
			"\t\twhile (list.pop()) list.shift();",
			"\t} while (list.pop());",
		]),
		"lib/if-in-try.ts": writeFunction([
			"\ttry {",
			"\t\tif (list[0]) return 1;",
			"\t} finally {",
			"\t\tlist.pop();",
			"\t}",
		]),
		"lib/try-in-switch.ts": writeFunction([
			"\tswitch (list[0]) {",
			"\t\tdefault:",
			"\t\t\ttry {",
			"\t\t\t\tlist.pop();",
			"\t\t\t} catch {}",
			"\t}",
		]),
		"lib/if-in-loop-in-if.ts": writeFunction([
			"\tif (list[0]) {",
			"\t\tfor (const item in list) {",
			"\t\t\tif (item) return 1;",
			"\t\t}",
			"\t}",
		]),
		"lib/if-in-if-in-loop.ts": writeFunction([
			"\tfor (let index = 0; index < 1; index += 1) {",
			"\t\tif (list[0]) {",
			"\t\t\tif (list[1]) return 1;",
			"\t\t}",
			"\t}",
		]),
	});
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(
		listPluginRefusal(result.output),
		[
			"lib/if-in-if-in-loop.ts:4 branches",
			"lib/if-in-if.ts:3 branches",
			"lib/if-in-loop-in-if.ts:3 branches",
			"lib/if-in-loop-in-if.ts:4 branches",
			"lib/if-in-try.ts:3 branches",
			"lib/loop-in-if.ts:3 branches",
			"lib/loop-in-loop.ts:3 branches",
			"lib/switch-in-loop.ts:3 branches",
			"lib/try-in-switch.ts:4 branches",
		],
		result.output,
	);
});

test("edge: skips the temporary runner and a file that git ignores, and no other folder", async () => {
	const result = await runStaticCheck({
		".gitignore": "built/\n",
		"built/run.ts": elseText,
		".agents/skills/kanthord/scripts/run.ts": elseText,
		".agents/skills/sample/scripts/run.ts": elseText,
	});
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(
		listPluginRefusal(result.output),
		[".agents/skills/sample/scripts/run.ts:4 branches"],
		result.output,
	);
});
