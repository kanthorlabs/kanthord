import assert from "node:assert/strict";
import { existsSync, rmSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import {
	commit,
	firstSubject,
	makeRepository,
	readSubject,
	runGit,
	stageText,
} from "./support/hook.ts";

test("refuses a commit while check:static fails and makes it when it passes", () => {
	using directory = makeRepository("test ! -e bad");
	stageText(directory.path, { bad: "bad\n" });
	const refused = commit(directory.path, "feat: add a file");
	assert.equal(refused.status, 1, refused.stderr);
	assert.equal(readSubject(directory.path), firstSubject);

	rmSync(join(directory.path, "bad"));
	runGit(directory.path, ["rm", "--cached", "--quiet", "bad"]);
	stageText(directory.path, { good: "good\n" });
	const made = commit(directory.path, "feat: add a file");
	assert.equal(made.status, 0, made.stderr);
	assert.equal(readSubject(directory.path), "feat: add a file");
});

test("edge: the hook runs check:static and no other script", () => {
	using directory = makeRepository("touch checked");
	stageText(directory.path, {
		"package.json": JSON.stringify({
			scripts: {
				"check:static": "touch checked",
				check: "touch other",
				test: "touch other",
			},
		}),
	});
	const result = commit(directory.path, "test: add the scripts");
	assert.equal(result.status, 0, result.stderr);
	assert.ok(existsSync(join(directory.path, "checked")));
	assert.ok(!existsSync(join(directory.path, "other")));
});
