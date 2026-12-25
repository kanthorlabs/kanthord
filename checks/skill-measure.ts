import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { z } from "zod";

const folder = ".agents/skills";

const resultSchema = z.object({ skill: z.string() });

const readContent = (file: string) =>
	existsSync(file) ? readFileSync(file) : Buffer.alloc(0);

const readMeasuredHash = (line: string) => {
	try {
		return resultSchema.safeParse(JSON.parse(line)).data?.skill;
	} catch {
		return undefined;
	}
};

const findReason = (name: string) => {
	const skillFile = `${folder}/${name}/SKILL.md`;
	if (!existsSync(skillFile)) {
		return "the skill has an eval/ folder and no SKILL.md.";
	}
	const resultText = readContent(`${folder}/${name}/eval/primary.jsonl`)
		.toString("utf8")
		.trimEnd();
	if (resultText === "") {
		return "eval/primary.jsonl has no result.";
	}
	const measuredHash = readMeasuredHash(resultText.split("\n").at(-1) ?? "");
	if (measuredHash === undefined) {
		return "the last line of eval/primary.jsonl is not a result with a skill.";
	}
	const currentHash = createHash("sha256")
		.update(readFileSync(skillFile))
		.digest("hex")
		.slice(0, 12);
	return measuredHash === currentHash
		? undefined
		: "SKILL.md changed after its last measurement.";
};

const nameList = existsSync(folder) ? readdirSync(folder) : [];
const refusalList = nameList
	.filter((name) => existsSync(`${folder}/${name}/eval`))
	.flatMap((name) => {
		const reason = findReason(name);
		return reason === undefined
			? []
			: [
					`${folder}/${name}/SKILL.md: skill-measure: ${reason} Measure it with: node ${folder}/${name}/eval/run.ts --note "<what changed>"`,
				];
	});

for (const refusal of refusalList) {
	console.error(refusal);
}
process.exitCode = refusalList.length === 0 ? 0 : 1;
