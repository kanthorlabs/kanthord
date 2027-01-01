import assert from "node:assert/strict";
import { test } from "node:test";
import { listScriptRefusal } from "./support/refusal.ts";
import { runStaticCheck } from "./support/repository.ts";

const writeLine = (count: number) =>
	Array.from(
		{ length: count },
		(_, index) => `export const item${index} = ${index};\n`,
	).join("");

const header =
	'import { test } from "node:test";\n\ntest("counts", () => {});\n';

const writeTest = (count: number) => `${header}${writeLine(count - 3)}`;

test("accepts 500 lines of code and 1,000 lines of a test", async () => {
	const result = await runStaticCheck({
		"src/item.ts": writeLine(500),
		"e2e/item.test.ts": writeTest(1000),
	});
	assert.equal(result.status, 0, result.output);
});

test("edge: refuses 501 lines of code and 1,001 lines of a test", async () => {
	const result = await runStaticCheck({
		"src/item.ts": writeLine(501),
		"src/open.ts": writeLine(501).trimEnd(),
		"e2e/item.test.ts": writeTest(1001),
	});
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(
		listScriptRefusal(result.output, "file-size"),
		["e2e/item.test.ts:1001", "src/item.ts:501", "src/open.ts:501"],
		result.output,
	);
});

test("edge: skips the temporary runner and a file that git ignores", async () => {
	const result = await runStaticCheck({
		".agents/skills/kanthord/scripts/run.ts": writeLine(501),
		".gitignore": "built/\n",
		"built/item.ts": writeLine(501),
	});
	assert.equal(result.status, 0, result.output);
});
