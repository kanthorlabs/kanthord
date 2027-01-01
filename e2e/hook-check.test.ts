import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { hasPath, removePath } from "./support/file.ts";
import {
	commit,
	firstSubject,
	makeRepository,
	readSubject,
	runGit,
	stageText,
} from "./support/hook.ts";

test("refuses a commit while check:static fails and makes it when it passes", async () => {
	await using directory = await makeRepository("test ! -e bad");
	await stageText(directory.path, { bad: "bad\n" });
	const refused = await commit(directory.path, "feat: add a file");
	assert.equal(refused.status, 1, refused.stderr);
	assert.equal(await readSubject(directory.path), firstSubject);

	await removePath(join(directory.path, "bad"));
	await runGit(directory.path, ["rm", "--cached", "--quiet", "bad"]);
	await stageText(directory.path, { good: "good\n" });
	const made = await commit(directory.path, "feat: add a file");
	assert.equal(made.status, 0, made.stderr);
	assert.equal(await readSubject(directory.path), "feat: add a file");
});

test("edge: the hook runs check:static and no other script", async () => {
	await using directory = await makeRepository("touch checked");
	await stageText(directory.path, {
		"package.json": JSON.stringify({
			scripts: {
				"check:static": "touch checked",
				check: "touch other",
				test: "touch other",
			},
		}),
	});
	const result = await commit(directory.path, "test: add the scripts");
	assert.equal(result.status, 0, result.stderr);
	assert.ok(await hasPath(join(directory.path, "checked")));
	assert.ok(!(await hasPath(join(directory.path, "other"))));
});
