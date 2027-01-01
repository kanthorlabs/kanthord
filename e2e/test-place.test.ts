import assert from "node:assert/strict";
import { test } from "node:test";
import { listScriptRefusal } from "./support/refusal.ts";
import { runStaticCheck } from "./support/repository.ts";

const list = "checks/test-place.json";

const text = 'import { test } from "node:test";\n\ntest("reads", () => {});\n';

type Entry = { path: string; reason: string };

const writeList = (entryList: Entry[]) =>
	`${JSON.stringify(entryList, null, "\t")}\n`;

const entry = (path: string) => ({ path, reason: "no command reaches it" });

const listPlace = async (textByFile: Record<string, string>) => {
	const result = await runStaticCheck(textByFile);
	assert.equal(result.status, 1, result.output);
	return listScriptRefusal(result.output, "test-place");
};

test("accepts a test in e2e/, and one outside it that the list names with a reason", async () => {
	const result = await runStaticCheck({
		"e2e/store.test.ts": text,
		"src/store.test.ts": text,
		"checks/rule.test.ts": text,
		[list]: writeList([
			entry("src/store.test.ts"),
			entry("checks/rule.test.ts"),
		]),
	});
	assert.equal(result.status, 0, result.output);
});

test("edge: refuses a test outside e2e/ without an entry", async () => {
	assert.deepEqual(
		await listPlace({
			"src/store.test.ts": text,
			"checks/rule.test.ts": text,
			"src/e2e/deep.test.ts": text,
			"root.test.ts": text,
		}),
		[
			"checks/rule.test.ts",
			"root.test.ts",
			"src/e2e/deep.test.ts",
			"src/store.test.ts",
		],
	);
});

test("edge: refuses an entry without a file, without a reason and of a test that never runs", async () => {
	const result = await runStaticCheck({
		"src/store.test.ts": text,
		"lib/store.test.ts": text,
		[list]: writeList([
			entry("src/missing.test.ts"),
			{ path: "src/store.test.ts", reason: "  " },
			entry("lib/store.test.ts"),
		]),
	});
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(listScriptRefusal(result.output, "test-place"), [
		list,
		list,
		list,
	]);
	for (const path of ["src/missing", "src/store", "lib/store"]) {
		assert.ok(result.output.includes(`${path}.test.ts`), result.output);
	}
});

test("edge: refuses a list of another shape", async () => {
	for (const content of ['[{ "path": "src/store.test.ts" }]\n', "{}\n"]) {
		assert.deepEqual(await listPlace({ [list]: content }), [list]);
	}
});

test("edge: refuses a spec file and a test file that check never runs", async () => {
	const fileList = [
		"e2e/store.spec.ts",
		"e2e/store.test.js",
		"e2e/store.test.mts",
		"src/store.spec.js",
	];
	assert.deepEqual(
		await listPlace(
			Object.fromEntries(
				fileList.map((file) => [file, "export const one = 1;\n"]),
			),
		),
		fileList,
	);
});
