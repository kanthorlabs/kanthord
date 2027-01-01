import assert from "node:assert/strict";
import { test } from "node:test";
import { listPluginRefusal } from "./support/refusal.ts";
import { runStaticCheck } from "./support/repository.ts";

const importValue = [
	'import { execFile } from "node:child_process";',
	"",
	'export const run = () => execFile("true", { timeout: 1000 });',
	"",
].join("\n");

const importType = [
	'import type { ChildProcess } from "node:child_process";',
	"",
	"export type Tool = ChildProcess;",
	"",
].join("\n");

test("accepts node:child_process in e2e/support/process/", async () => {
	const result = await runStaticCheck({
		"e2e/support/process/use.ts": importValue,
		"e2e/support/process/type.ts": importType,
	});
	assert.equal(result.status, 0, result.output);
});

test("edge: refuses node:child_process in another file of e2e/support/", async () => {
	for (const text of [importValue, importType]) {
		const fileList = ["e2e/support/home.ts", "e2e/support/outside.ts"];
		const result = await runStaticCheck(
			Object.fromEntries(fileList.map((file) => [file, text])),
		);
		assert.equal(result.status, 1, result.output);
		assert.deepEqual(
			listPluginRefusal(result.output),
			fileList.map((file) => `${file}:1 boundaries`),
			result.output,
		);
	}
});
