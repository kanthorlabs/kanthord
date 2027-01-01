import assert from "node:assert/strict";
import { test } from "node:test";
import {
	commit,
	firstSubject,
	makeRepository,
	readSubject,
	stageText,
} from "./support/hook.ts";

test("makes a commit with a right subject", async () => {
	await using directory = await makeRepository("exit 0");
	await stageText(directory.path, { note: "note\n" });
	const result = await commit(directory.path, "docs: add a note");
	assert.equal(result.status, 0, result.stderr);
	assert.equal(await readSubject(directory.path), "docs: add a note");
});

test("edge: refuses a commit with a wrong subject", async () => {
	await using directory = await makeRepository("exit 0");
	await stageText(directory.path, { note: "note\n" });
	const result = await commit(directory.path, "add a note");
	assert.equal(result.status, 1, result.stderr);
	assert.ok(result.stderr.startsWith("commit: "), result.stderr);
	assert.equal(await readSubject(directory.path), firstSubject);
});
