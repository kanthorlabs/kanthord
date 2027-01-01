import assert from "node:assert/strict";
import { test } from "node:test";
import { listPluginRefusal, listScriptRefusal } from "./support/refusal.ts";
import { runStaticCheck } from "./support/repository.ts";

const nameList = ["biome.json", "biome.jsonc", ".biome.json", ".biome.jsonc"];

const silencingConfig = `${JSON.stringify({ root: false, linter: { enabled: false } })}\n`;

const branchCode = [
	"export const read = (isSet: boolean) => {",
	"\tif (isSet) return 1;",
	"\telse return 2;",
	"};",
	"",
].join("\n");

test("accepts biome.json at the root as the only config, also with other files named biome", async () => {
	const result = await runStaticCheck({
		"docs/biome.md": "# Biome\n",
		"src/biome.ts": "export const count = 1;\n",
	});
	assert.equal(result.status, 0, result.output);
});

test("edge: refuses each name of a config that turns the linter off, in src/ and below it", async () => {
	for (const name of nameList) {
		const configList = [`src/${name}`, `src/deep/${name}`];
		const result = await runStaticCheck({
			...Object.fromEntries(configList.map((file) => [file, silencingConfig])),
			"src/read.ts": branchCode,
			"src/deep/read.ts": branchCode,
		});
		assert.equal(result.status, 1, result.output);
		assert.deepEqual(listPluginRefusal(result.output), [], result.output);
		assert.deepEqual(
			listScriptRefusal(result.output, "suppressions"),
			configList.sort(),
			result.output,
		);
	}
});

test("edge: refuses each other name of a config at the root", async () => {
	const otherList = nameList.filter((name) => name !== "biome.json");
	const result = await runStaticCheck(
		Object.fromEntries(otherList.map((name) => [name, "{}\n"])),
	);
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(
		listScriptRefusal(result.output, "suppressions"),
		otherList.sort(),
		result.output,
	);
});
