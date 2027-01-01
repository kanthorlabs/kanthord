import { createHash } from "node:crypto";
import { access, readdir, readFile } from "node:fs/promises";
import { z } from "zod";

const folder = ".agents/skills";

const resultSchema = z.object({ skill: z.string() });

const hasPath = (path: string) =>
	access(path).then(
		() => true,
		() => false,
	);

const readContent = async (file: string) =>
	(await hasPath(file)) ? readFile(file) : Buffer.alloc(0);

const readMeasuredHash = (line: string) => {
	try {
		return resultSchema.safeParse(JSON.parse(line)).data?.skill;
	} catch {
		return undefined;
	}
};

const findReason = async (name: string) => {
	const skillFile = `${folder}/${name}/SKILL.md`;
	if (!(await hasPath(skillFile))) {
		return "the skill has an eval/ folder and no SKILL.md.";
	}
	const content = await readContent(`${folder}/${name}/eval/primary.jsonl`);
	const resultText = content.toString("utf8").trimEnd();
	if (resultText === "") {
		return "eval/primary.jsonl has no result.";
	}
	const measuredHash = readMeasuredHash(resultText.split("\n").at(-1) ?? "");
	if (measuredHash === undefined) {
		return "the last line of eval/primary.jsonl is not a result with a skill.";
	}
	const currentHash = createHash("sha256")
		.update(await readFile(skillFile))
		.digest("hex")
		.slice(0, 12);
	return measuredHash === currentHash
		? undefined
		: "SKILL.md changed after its last measurement.";
};

const findRefusalList = async (name: string) => {
	if (!(await hasPath(`${folder}/${name}/eval`))) return [];
	const reason = await findReason(name);
	return reason === undefined
		? []
		: [
				`${folder}/${name}/SKILL.md: skill-measure: ${reason} Measure it with: node ${folder}/${name}/eval/run.ts --note "<what changed>"`,
			];
};

const nameList = (await hasPath(folder)) ? await readdir(folder) : [];
const foundList = await Array.fromAsync(nameList, findRefusalList);
const refusalList = foundList.flat();

for (const refusal of refusalList) {
	console.error(refusal);
}
process.exitCode = refusalList.length === 0 ? 0 : 1;
