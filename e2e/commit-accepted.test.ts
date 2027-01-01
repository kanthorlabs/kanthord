import assert from "node:assert/strict";
import { test } from "node:test";
import { checkMessage } from "./support/commit.ts";

const typeList = ["feat", "fix", "docs", "style", "refactor", "test", "chore"];

const assertAccepted = async (message: string) => {
	const result = await checkMessage(message);
	assert.equal(result.status, 0, `${message}\n${result.stderr}`);
	assert.equal(result.stdout, "");
	assert.equal(result.stderr, "");
};

test("accepts every type, with and without a scope", async () => {
	for (const type of typeList) {
		await assertAccepted(`${type}: add the check\n`);
		await assertAccepted(`${type}(commit-2): add the check\n`);
	}
});

test("edge: accepts a message with a body and the comment lines of git", async () => {
	await assertAccepted(
		[
			"# Please enter the commit message for your changes.",
			"",
			"fix: read the first line that is no comment",
			"",
			"A body is free text: it has no form.",
			"# On branch main",
			"",
		].join("\n"),
	);
});

test("edge: accepts the subject that git writes for a merge and for a revert", async () => {
	await assertAccepted("Merge branch 'main' into docs/config\n");
	await assertAccepted(
		'Revert "feat: add the check"\n\nThis reverts a commit.\n',
	);
});
