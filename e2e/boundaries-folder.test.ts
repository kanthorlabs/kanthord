import assert from "node:assert/strict";
import { test } from "node:test";
import { listScriptRefusal } from "./support/refusal.ts";
import { runStaticCheck } from "./support/repository.ts";

const value = "export const value = 1;\n";

test("accepts a repository without a folder src inside src/", async () => {
	const result = await runStaticCheck({
		"src/src.ts": value,
		"src/store/file.ts": value,
		"src/git/source/file.ts": value,
		"checks/src/src/file.ts": value,
		"e2e/support/src/file.ts": value,
	});
	assert.equal(result.status, 0, result.output);
	assert.deepEqual(listScriptRefusal(result.output, "boundaries"), []);
});

test("edge: refuses each file in a folder src inside src/", async () => {
	const result = await runStaticCheck({
		"src/src/value.ts": value,
		"src/git/src/store/file.ts": value,
		"src/git/src/note.md": "# Note\n",
		".gitignore": "ignored.ts\n",
		"src/git/src/ignored.ts": value,
	});
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(
		listScriptRefusal(result.output, "boundaries"),
		["src/git/src/note.md", "src/git/src/store/file.ts", "src/src/value.ts"],
		result.output,
	);
});
