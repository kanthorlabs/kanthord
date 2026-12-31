import { spawnSync } from "node:child_process";
import {
	copyFileSync,
	mkdirSync,
	mkdtempSync,
	openSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, relative, resolve } from "node:path";
import { z } from "zod";

const model = "anthropic/claude-opus-5-6:high";
const skillFile = ".agents/skills/planning-review/SKILL.md";
const contractScript = ".agents/skills/planning-story/scripts/contracts.ts";
const sizeScript = ".agents/skills/planning-story/scripts/size.ts";
const mainRef = "refs/remotes/origin/main";

type RunParams = { cwd: string };

const roleSchema = z.looseObject({ role: z.string() });

const messageSchema = z.object({
	role: z.string(),
	stopReason: z.string().optional(),
	usage: z.object({ cost: z.object({ total: z.number() }) }).optional(),
	content: z.array(z.object({ type: z.string(), text: z.string().optional() })),
});

const [branch, requestFile] = process.argv.slice(2);
if (branch === undefined || requestFile === undefined) {
	console.error(
		"Usage: node .agents/skills/planning-review/scripts/start.ts <branch> <request file>",
	);
	process.exit(2);
}

const root = resolve(import.meta.dirname, "../../../..");
const resultFolder = join(
	root,
	".dev/review",
	new Date().toISOString().replaceAll(":", "-"),
);
const work = mkdtempSync(join(tmpdir(), "planning-review-"));
const tree = join(work, "tree");

const run = (command: string, argumentList: string[], params: RunParams) => {
	const result = spawnSync(command, argumentList, {
		cwd: params.cwd,
		stdio: ["ignore", 2, 2],
	});
	if (result.status !== 0) {
		rmSync(work, { recursive: true, force: true });
		console.error(`Not reviewed: ${command} ${argumentList[0]} failed.`);
		process.exit(1);
	}
};

mkdirSync(resultFolder, { recursive: true });
copyFileSync(requestFile, join(resultFolder, "request.md"));
run("git", ["clone", "-q", "--branch", branch, root, tree], { cwd: root });
run("git", ["fetch", "-q", "origin", `+${mainRef}:${mainRef}`], { cwd: tree });
run("node", [contractScript, "check"], { cwd: tree });
run("node", [sizeScript], { cwd: tree });
run("pnpm", ["install", "--frozen-lockfile"], { cwd: tree });

const outputFile = join(resultFolder, "output.jsonl");
spawnSync(
	"pi",
	[
		...["-p", "--mode", "json", "--model", model, "--no-session"],
		...["-ne", "-ns", "-np", "-nc", "--no-mcp", "--no-approve", "--offline"],
		`Read \`${skillFile}\` and do the review that its part "Review" describes.\n\n${readFileSync(requestFile, "utf8")}`,
	],
	{ cwd: tree, stdio: ["ignore", openSync(outputFile, "w"), 2] },
);
rmSync(work, { recursive: true, force: true });

const messageList = readFileSync(outputFile, "utf8")
	.split("\n")
	.filter((line) => line.startsWith('{"type":"message_end"'))
	.map((line) => roleSchema.parse(JSON.parse(line).message))
	.filter((message) => message.role === "assistant")
	.map((message) => messageSchema.parse(message));
const cost = messageList.reduce(
	(sum, message) => sum + (message.usage?.cost.total ?? 0),
	0,
);
const answer = messageList
	.at(-1)
	?.content.map((part) => part.text ?? "")
	.join("");
if (messageList.at(-1)?.stopReason !== "stop" || !answer) {
	console.error(
		`Not reviewed: the reviewer gave no answer. Its output is in ${relative(root, outputFile)}.`,
	);
	process.exit(1);
}

const findingFile = join(resultFolder, "findings.md");
writeFileSync(findingFile, `${answer}\n`);
console.log(
	JSON.stringify({
		finding_file: relative(root, findingFile),
		cost: Number(cost.toFixed(2)),
	}),
);
