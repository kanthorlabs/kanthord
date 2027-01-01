import { type ChildProcess, spawn } from "node:child_process";
import {
	copyFile,
	mkdir,
	mkdtemp,
	open,
	readFile,
	rm,
	writeFile,
} from "node:fs/promises";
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
const work = await mkdtemp(join(tmpdir(), "planning-review-"));
const tree = join(work, "tree");

const readStatus = (child: ChildProcess) =>
	new Promise<number | null>((done) => {
		child.on("error", () => done(null));
		child.on("close", done);
	});

const run = async (
	command: string,
	argumentList: string[],
	params: RunParams,
) => {
	const child = spawn(command, argumentList, {
		cwd: params.cwd,
		stdio: ["ignore", 2, 2],
	});
	if ((await readStatus(child)) !== 0) {
		await rm(work, { recursive: true, force: true });
		console.error(`Not reviewed: ${command} ${argumentList[0]} failed.`);
		process.exit(1);
	}
};

await mkdir(resultFolder, { recursive: true });
await copyFile(requestFile, join(resultFolder, "request.md"));
await run("git", ["clone", "-q", "--branch", branch, root, tree], {
	cwd: root,
});
await run("git", ["fetch", "-q", "origin", `+${mainRef}:${mainRef}`], {
	cwd: tree,
});
await run("node", [contractScript, "check"], { cwd: tree });
await run("node", [sizeScript], { cwd: tree });
await run("pnpm", ["install", "--frozen-lockfile"], { cwd: tree });

const request = await readFile(requestFile, "utf8");
const outputFile = join(resultFolder, "output.jsonl");
const output = await open(outputFile, "w");
const reviewer = spawn(
	"pi",
	[
		...["-p", "--mode", "json", "--model", model, "--no-session"],
		...["-ne", "-ns", "-np", "-nc", "--no-mcp", "--no-approve", "--offline"],
		`Read \`${skillFile}\` and do the review that its part "Review" describes.\n\n${request}`,
	],
	{ cwd: tree, stdio: ["ignore", output.fd, 2] },
);
await readStatus(reviewer);
await output.close();
await rm(work, { recursive: true, force: true });

const written = await readFile(outputFile, "utf8");
const messageList = written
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
await writeFile(findingFile, `${answer}\n`);
console.log(
	JSON.stringify({
		finding_file: relative(root, findingFile),
		cost: Number(cost.toFixed(2)),
	}),
);
