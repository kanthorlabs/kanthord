import assert from "node:assert/strict";
import { test } from "node:test";
import { runStaticCheck } from "./support/repository.ts";

const correctModuleText = "export const count: number = 1;\n";
const correctCommonText =
	"const count: number = 1;\nmodule.exports = { count };\n";
const wrongModuleText = 'export const count: number = "one";\n';
const wrongCommonText =
	'const count: number = "one";\nmodule.exports = { count };\n';

test("accepts correct .mts and .cts files, also below .agents/", async () => {
	const result = await runStaticCheck({
		"src/count.mts": correctModuleText,
		"src/total.cts": correctCommonText,
		".agents/skills/sample/scripts/run.mts": correctModuleText,
		".agents/skills/sample/scripts/load.cts": correctCommonText,
	});
	assert.equal(result.status, 0, result.output);
});

test("edge: refuses a type error in a .mts and in a .cts file", async () => {
	const result = await runStaticCheck({
		"src/count.mts": wrongModuleText,
		"src/total.cts": wrongCommonText,
	});
	assert.equal(result.status, 1, result.output);
	assert.ok(
		result.output.includes("src/count.mts(1,14): error TS2322"),
		result.output,
	);
	assert.ok(
		result.output.includes("src/total.cts(1,7): error TS2322"),
		result.output,
	);
});

test("edge: refuses a type error in a .mts and a .cts file below .agents/", async () => {
	const result = await runStaticCheck({
		".agents/skills/sample/scripts/run.mts": wrongModuleText,
		".agents/skills/sample/scripts/load.cts": wrongCommonText,
	});
	assert.equal(result.status, 1, result.output);
	assert.ok(
		result.output.includes(
			".agents/skills/sample/scripts/run.mts(1,14): error TS2322",
		),
		result.output,
	);
	assert.ok(
		result.output.includes(
			".agents/skills/sample/scripts/load.cts(1,7): error TS2322",
		),
		result.output,
	);
});
