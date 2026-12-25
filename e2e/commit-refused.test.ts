import assert from "node:assert/strict";
import type { SpawnSyncReturns } from "node:child_process";
import { test } from "node:test";
import { checkMessage, runCommitCheck } from "./support/commit.ts";

const assertRefusal = (result: SpawnSyncReturns<string>) => {
	assert.equal(result.status, 1, result.stderr);
	assert.equal(result.stdout, "");
	const lineList = result.stderr.split("\n");
	assert.equal(lineList.length, 2, result.stderr);
	assert.ok(lineList[0]?.startsWith("commit: "), result.stderr);
};

const assertRefused = (messageList: string[]) => {
	for (const message of messageList) {
		assertRefusal(checkMessage(message));
	}
};

test("refuses a subject with an unknown type", () => {
	assertRefused([
		"feature: add the check\n",
		"Feat: add the check\n",
		"add the check\n",
	]);
});

test("edge: refuses a missing subject and one with a space at its start or end", () => {
	assertRefused([
		"feat\n",
		"feat:\n",
		"feat: \n",
		"feat(commit): \n",
		"feat:add the check\n",
		"feat:  add the check\n",
		"feat: add the check \n",
	]);
});

test("edge: refuses a wrong scope", () => {
	assertRefused([
		"feat(): add the check\n",
		"feat(Commit): add the check\n",
		"feat(commit_check): add the check\n",
		"feat(commit check): add the check\n",
		"feat(commit: add the check\n",
		"feat (commit): add the check\n",
	]);
});

test("edge: refuses a message without a subject line", () => {
	assertRefused(["", "\n\n", "# feat: add the check\n"]);
});

test("edge: refuses a fixup and a squash subject", () => {
	assertRefused([
		"fixup! feat: add the check\n",
		"squash! feat: add the check\n",
	]);
});

test("edge: refuses a call without a file and with a missing one", () => {
	assertRefusal(runCommitCheck([]));
	assertRefusal(runCommitCheck(["missing-message"]));
});
