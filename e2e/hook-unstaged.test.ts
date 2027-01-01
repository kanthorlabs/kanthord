import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { removePath, setTime } from "./support/file.ts";
import {
	commit,
	firstSubject,
	makeRepository,
	mustRunGit,
	readSubject,
	runGit,
	stageText,
	writeText,
} from "./support/hook.ts";

const makeTrackedRepository = async () =>
	await makeRepository("exit 0", {
		"first-note": "one\n",
		"second-note": "one\n",
	});

test("refuses a commit while a tracked file has unstaged changes", async () => {
	await using directory = await makeTrackedRepository();
	await stageText(directory.path, { "first-note": "two\n" });
	await writeText(directory.path, { "second-note": "two\n" });
	const refused = await commit(directory.path, "docs: change the notes");
	assert.equal(refused.status, 1, refused.stderr);
	assert.ok(refused.stderr.includes("second-note"), refused.stderr);
	assert.ok(!refused.stderr.includes("first-note"), refused.stderr);
	assert.equal(await readSubject(directory.path), firstSubject);

	await mustRunGit(directory.path, ["add", "second-note"]);
	const made = await commit(directory.path, "docs: change the notes");
	assert.equal(made.status, 0, made.stderr);
});

test("edge: refuses a commit while the removal of a tracked file is not staged", async () => {
	await using directory = await makeTrackedRepository();
	await stageText(directory.path, { "first-note": "two\n" });
	await removePath(join(directory.path, "second-note"));
	const result = await commit(directory.path, "docs: change a note");
	assert.equal(result.status, 1, result.stderr);
	assert.ok(result.stderr.includes("second-note"), result.stderr);
});

test("edge: makes a commit while an untracked file is in the folder", async () => {
	await using directory = await makeTrackedRepository();
	await stageText(directory.path, { "first-note": "two\n" });
	await writeText(directory.path, { "other-note": "one\n" });
	const result = await commit(directory.path, "docs: change a note");
	assert.equal(result.status, 0, result.stderr);
});

test("edge: makes a commit while a file has a new time and the same text", async () => {
	await using directory = await makeTrackedRepository();
	await stageText(directory.path, { "first-note": "two\n" });
	await setTime(join(directory.path, "second-note"), 0);
	const result = await commit(directory.path, "docs: change a note");
	assert.equal(result.status, 0, result.stderr);
});

test("edge: makes a commit that stages every tracked change itself", async () => {
	await using directory = await makeTrackedRepository();
	await writeText(directory.path, { "first-note": "two\n" });
	const result = await runGit(directory.path, [
		"commit",
		"--all",
		"--message",
		"docs: change a note",
	]);
	assert.equal(result.status, 0, result.stderr);
});

test("edge: refuses a commit of one path that leaves a staged change out", async () => {
	await using directory = await makeTrackedRepository();
	await stageText(directory.path, {
		"first-note": "two\n",
		"second-note": "two\n",
	});
	const result = await runGit(directory.path, [
		"commit",
		"--message",
		"docs: change a note",
		"first-note",
	]);
	assert.equal(result.status, 1, result.stderr);
	assert.ok(result.stderr.includes("second-note"), result.stderr);
	assert.equal(await readSubject(directory.path), firstSubject);
});
