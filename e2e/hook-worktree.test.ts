import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { hasPath } from "./support/file.ts";
import { createHome } from "./support/home.ts";
import {
	commit,
	firstSubject,
	makeRepository,
	mustRunGit,
	readSubject,
	readText,
	stageText,
} from "./support/hook.ts";

const checkProgram = `
import { execFileSync } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";

const output = execFileSync("git", ["rev-parse", "--local-env-vars"], {
	encoding: "utf8",
});
const seenList = output.trim().split("\\n").filter((name) => name in process.env);
writeFileSync("seen", seenList.join(" "));
execFileSync("git", ["init", "--quiet", "fresh"]);
process.exitCode = existsSync("bad") ? 1 : 0;
`;

const addWorktree = async (repository: string) => {
	const directory = await createHome();
	await mustRunGit(repository, ["worktree", "add", "--quiet", directory.path]);
	return directory;
};

test("gives check:static no variable of git in a worktree", async () => {
	await using repository = await makeRepository("node check.js", {
		"check.js": checkProgram,
	});
	await using worktree = await addWorktree(repository.path);
	await stageText(worktree.path, { note: "note\n" });
	const result = await commit(worktree.path, "docs: add a note");
	assert.equal(result.status, 0, result.stderr);
	assert.equal(await readSubject(worktree.path), "docs: add a note");
	assert.equal(await readText(worktree.path, "seen"), "");
	assert.ok(await hasPath(join(worktree.path, "fresh", ".git")));
});

test("edge: refuses a bad change in a worktree", async () => {
	await using repository = await makeRepository("node check.js", {
		"check.js": checkProgram,
	});
	await using worktree = await addWorktree(repository.path);
	await stageText(worktree.path, { bad: "bad\n" });
	const result = await commit(worktree.path, "feat: add a file");
	assert.equal(result.status, 1, result.stderr);
	assert.equal(await readSubject(worktree.path), firstSubject);
});
