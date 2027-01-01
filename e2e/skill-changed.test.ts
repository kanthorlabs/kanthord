import assert from "node:assert/strict";
import { test } from "node:test";
import { listScriptRefusal } from "./support/refusal.ts";
import { runStaticCheck } from "./support/repository.ts";
import { hashSkill, writeResult, writeSkill } from "./support/skill.ts";

const skillText = writeSkill("case");

const current = writeResult(hashSkill(skillText));

const skillFile = (name: string) => `.agents/skills/${name}/SKILL.md`;

const resultFile = (name: string) =>
	`.agents/skills/${name}/eval/primary.jsonl`;

const assertRefused = async (
	textByFile: Record<string, string>,
	nameList: string[],
) => {
	const result = await runStaticCheck(textByFile);
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(
		listScriptRefusal(result.output, "skill-measure"),
		nameList.map(skillFile).sort(),
		result.output,
	);
	for (const name of nameList) {
		const command = `node .agents/skills/${name}/eval/run.ts`;
		assert.ok(result.output.includes(command), result.output);
	}
};

test("refuses a SKILL.md that changed after its measurement", async () => {
	await assertRefused(
		{
			[skillFile("changed")]: `${skillText}One more rule.\n`,
			[resultFile("changed")]: current,
			[skillFile("kept")]: skillText,
			[resultFile("kept")]: current,
		},
		["changed"],
	);
});

test("edge: refuses a missing and an empty result", async () => {
	await assertRefused(
		{
			[skillFile("missing")]: skillText,
			".agents/skills/missing/eval/secondary.jsonl": current,
			[skillFile("empty")]: skillText,
			[resultFile("empty")]: "\n",
		},
		["empty", "missing"],
	);
});

test("edge: refuses a last line that is not a result with a skill", async () => {
	const lineByName = {
		cut: '{"skill":',
		unnamed: '{"note":"no skill"}',
		number: '{"skill":1}',
		nothing: "null",
	};
	const textByFile = Object.fromEntries(
		Object.entries(lineByName).flatMap(([name, line]) => [
			[skillFile(name), skillText],
			[resultFile(name), `${current}${line}\n`],
		]),
	);
	await assertRefused(textByFile, Object.keys(lineByName));
});

test("edge: refuses a result of a skill without SKILL.md", async () => {
	await assertRefused({ [resultFile("gone")]: current }, ["gone"]);
});
