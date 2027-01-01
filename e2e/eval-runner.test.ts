import assert from "node:assert/strict";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { createHome, writeText } from "./support/home.ts";
import { runProgram } from "./support/process/run.ts";
import { listFile } from "./support/remote.ts";
import { writeSkill } from "./support/skill.ts";

const root = resolve(import.meta.dirname, "..");

const skillNameList = [
	"grilling",
	"planning-epic",
	"planning-review",
	"planning-story",
];

const runRunner = (file: string, argumentList: string[]) =>
	runProgram(process.execPath, [file, ...argumentList], { environment: {} });

test("the runner of each skill loads and refuses a repeat of 0", async () => {
	const resultList = await Promise.all(
		skillNameList.map((name) =>
			runRunner(join(root, ".agents/skills", name, "eval/run.ts"), [
				"--repeat",
				"0",
			]),
		),
	);

	assert.deepEqual(
		resultList.map((result) => result.status),
		[2, 2, 2, 2],
		resultList.map((result) => result.stderr).join(""),
	);
});

test("edge: refuses a skill that it has no cases for before it writes", async () => {
	await using home = await createHome();
	const skill = join(home.path, ".agents/skills/unknown-skill");
	const runner = join(root, ".agents/eval/run.ts");
	await writeText(join(skill, "SKILL.md"), writeSkill("unknown-skill"));
	await writeText(
		join(skill, "eval/run.ts"),
		`import ${JSON.stringify(runner)};\n`,
	);
	const fileList = await listFile(home.path);

	const result = await runRunner(join(skill, "eval/run.ts"), []);

	assert.equal(result.status, 2, result.stderr);
	assert.ok(result.stderr.includes("unknown-skill"), result.stderr);
	assert.deepEqual(await listFile(home.path), fileList);
});
