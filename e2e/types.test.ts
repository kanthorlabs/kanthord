import assert from "node:assert/strict";
import { test } from "node:test";
import { runStaticCheck } from "./support/repository.ts";

const wrongText = 'export const count: number = "one";\n';

test("accepts correct code, also below .agents/", async () => {
	const result = await runStaticCheck({
		"src/count.ts": "export const count: number = 1;\n",
		".agents/skills/sample/scripts/run.ts": "export const total: number = 2;\n",
	});
	assert.equal(result.status, 0, result.output);
});

test("edge: refuses a type error and names the file, the line and the rule", async () => {
	const result = await runStaticCheck({
		"src/count.ts": `export const total = 1;\n${wrongText}`,
	});
	assert.equal(result.status, 1, result.output);
	assert.ok(
		result.output.includes("src/count.ts(2,14): error TS2322"),
		result.output,
	);
});

test("edge: refuses a type error in a file below .agents/", async () => {
	const result = await runStaticCheck({
		".agents/skills/sample/scripts/run.ts": wrongText,
	});
	assert.equal(result.status, 1, result.output);
	assert.ok(
		result.output.includes(
			".agents/skills/sample/scripts/run.ts(1,14): error TS2322",
		),
		result.output,
	);
});
