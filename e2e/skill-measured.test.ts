import assert from "node:assert/strict";
import { test } from "node:test";
import { runStaticCheck } from "./support/repository.ts";
import { hashSkill, writeResult, writeSkill } from "./support/skill.ts";

const measured = ".agents/skills/measured";

const skillText = writeSkill("measured");

const olderHash = hashSkill("older text\n");

const passed = "== node checks/skill-measure.ts: passed";

test("accepts a current measurement with an older secondary result, and a skill without eval/", async () => {
	const result = await runStaticCheck({
		[`${measured}/SKILL.md`]: skillText,
		[`${measured}/eval/primary.jsonl`]: writeResult(
			olderHash,
			hashSkill(skillText),
		),
		[`${measured}/eval/secondary.jsonl`]: writeResult(olderHash),
		".agents/skills/plain/SKILL.md": writeSkill("plain"),
		".agents/skills/README.md": "# Skills\n",
	});
	assert.equal(result.status, 0, result.output);
	assert.ok(result.output.includes(passed), result.output);
});

test("edge: accepts a repository without skills", async () => {
	const result = await runStaticCheck({});
	assert.equal(result.status, 0, result.output);
	assert.ok(result.output.includes(passed), result.output);
});
