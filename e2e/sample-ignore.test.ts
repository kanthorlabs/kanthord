import assert from "node:assert/strict";
import { test } from "node:test";
import { listPluginRefusal } from "./support/refusal.ts";
import { runStaticCheck } from "./support/repository.ts";

const listScript = `${JSON.stringify({
	scripts: {
		"check:static":
			"git -c core.excludesFile=/dev/null ls-files --others --exclude-standard",
	},
})}\n`;

const text = "export const one = 1;\n";

const textByFile = {
	"package.json": listScript,
	"lib/sample.ts": text,
	"checks/own.ts": text,
};

const shownList = [
	"biome.json",
	"checks/own.ts",
	"lib/sample.ts",
	"node_modules",
	"package.json",
	"tsconfig.json",
];

const listShown = async (
	givenByFile: Record<string, string>,
	parent?: string,
) => {
	const result = await runStaticCheck(givenByFile, { parent });
	assert.equal(result.status, 0, result.output);
	return result.output.trimEnd().split("\n");
};

test("git ignores every copied file of checks/ in the sample repository", async () => {
	assert.deepEqual(await listShown(textByFile), shownList);
});

test("edge: ignores the copied files in a repository below the temporary folder", async () => {
	assert.deepEqual(await listShown(textByFile, "outer/inner"), shownList);
});

test("edge: does not ignore a copied file that the test gives", async () => {
	const pathList = await listShown({
		...textByFile,
		"checks/process/run.ts": text,
		"checks/test-place.json": "[]\n",
	});
	assert.deepEqual(
		pathList,
		[...shownList, "checks/process/run.ts", "checks/test-place.json"].sort(),
	);
});

test("edge: the checks of this repository still read a file of the test in checks/", async () => {
	const result = await runStaticCheck({
		"checks/own.ts": [
			"const run = (list: number[]) => {",
			"\tif (list[0]) {",
			"\t\treturn 1;",
			"\t} else {",
			"\t\tlist.pop();",
			"\t}",
			"\treturn list.length;",
			"};",
			"",
			"export const count = run([1]);",
			"",
		].join("\n"),
	});
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(
		listPluginRefusal(result.output),
		["checks/own.ts:4 branches"],
		result.output,
	);
});
