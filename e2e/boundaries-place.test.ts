import assert from "node:assert/strict";
import { test } from "node:test";
import { listPluginRefusal } from "./support/refusal.ts";
import { runStaticCheck } from "./support/repository.ts";

const importFile = [
	'import { constants } from "node:fs";',
	"",
	"export const toolList = [constants];",
	"",
].join("\n");

const listBoundary = async (textByFile: Record<string, string>) => {
	const result = await runStaticCheck(textByFile, { parent: "src" });
	assert.equal(result.status, 1, result.output);
	return listPluginRefusal(result.output).filter((refusal) =>
		refusal.endsWith(" boundaries"),
	);
};

test("accepts node:fs in checks/ of a repository below a folder src", async () => {
	const result = await runStaticCheck(
		{ "checks/outside.ts": importFile, "src/store/file.ts": importFile },
		{ parent: "src" },
	);
	assert.equal(result.status, 0, result.output);
});

test("edge: refuses a hidden loader in checks/ below a folder src", async () => {
	assert.deepEqual(
		await listBoundary({
			"checks/outside.ts": "export const load = process.getBuiltinModule;\n",
		}),
		["checks/outside.ts:1 boundaries"],
	);
});

test("edge: refuses node:fs in src/git/ below a folder src", async () => {
	assert.deepEqual(await listBoundary({ "src/git/file.ts": importFile }), [
		"src/git/file.ts:1 boundaries",
	]);
});
