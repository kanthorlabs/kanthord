import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import {
	access,
	appendFile,
	copyFile,
	mkdir,
	mkdtemp,
	readFile,
	realpath,
	rm,
	writeFile,
} from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { parseArgs } from "node:util";
import { caseList as grillingCaseList } from "../skills/grilling/eval/cases.ts";
import { caseList as planningEpicCaseList } from "../skills/planning-epic/eval/cases.ts";
import { caseList as planningReviewCaseList } from "../skills/planning-review/eval/cases.ts";
import { caseList as planningStoryCaseList } from "../skills/planning-story/eval/cases.ts";
import type { Case } from "./case.ts";

type Arm = "with" | "without";
type Reply = { text: string; cost: number; readList: string[] };
type PiParams = { cwd: string; model: string; argumentList: string[] };
type GradeParams = { answer: string; model: string };
type AttemptParams = { item: Case; arm: Arm; round: number };
type Run = {
	case: Case;
	arm: Arm;
	round: number;
	pass: Record<string, boolean>;
	second: Record<string, boolean> | null;
	skill_read: boolean;
	cost: number;
};

const { values: valueByName } = parseArgs({
	options: {
		model: { type: "string", default: "anthropic/claude-haiku-5-5:high" },
		judge: { type: "string", default: "anthropic/claude-opus-5-6:high" },
		answers: { type: "string" },
		repeat: { type: "string", default: "10" },
		parallel: { type: "string", default: "14" },
		case: { type: "string" },
		arm: { type: "string" },
		note: { type: "string", default: "" },
		skill: { type: "string" },
		"second-judge": { type: "string" },
		save: { type: "boolean", default: true },
	},
	allowNegative: true,
});

const readCount = (name: "repeat" | "parallel") => {
	const count = Number(valueByName[name]);
	if (!Number.isInteger(count) || count < 1) {
		console.error(`--${name} must be a whole number, and at least 1.`);
		process.exit(2);
	}
	return count;
};
const repeat = readCount("repeat");
const parallel = readCount("parallel");

const hasPath = (path: string) =>
	access(path).then(
		() => true,
		() => false,
	);

const startFile = process.argv[1] ?? "";
const here = (await hasPath(startFile))
	? dirname(await realpath(startFile))
	: "";
const skillName = basename(dirname(here));
if (
	basename(startFile) !== "run.ts" ||
	basename(here) !== "eval" ||
	!(await hasPath(join(here, "../SKILL.md")))
) {
	console.error(
		"Start the runner through a skill: node .agents/skills/<name>/eval/run.ts",
	);
	process.exit(2);
}
const caseListByName = new Map(
	Object.entries({
		grilling: grillingCaseList,
		"planning-epic": planningEpicCaseList,
		"planning-review": planningReviewCaseList,
		"planning-story": planningStoryCaseList,
	}),
);
const caseList = caseListByName.get(skillName);
if (!caseList) {
	console.error(
		`The runner has no cases for the skill ${skillName}. Add them to .agents/eval/run.ts.`,
	);
	process.exit(2);
}
const skillFile = valueByName.skill ?? join(here, "../SKILL.md");
const role =
	valueByName.model === "anthropic/claude-haiku-5-5:high"
		? "primary"
		: "secondary";
const resultFile = join(here, `${role}.jsonl`);
const hashText = (text: string | Buffer) =>
	createHash("sha256").update(text).digest("hex").slice(0, 12);
const hash = async (file: string) => hashText(await readFile(file));
const startedAt = new Date().toISOString();
const temp = await mkdtemp("/private/tmp/work-");
const skillRoot = await mkdtemp("/private/tmp/skill-");
const skill = join(skillRoot, skillName);
await mkdir(skill);
await copyFile(skillFile, join(skill, "SKILL.md"));
const answerDirectory = join(
	here,
	"../../../../.dev",
	`${skillName}-eval`,
	startedAt.replaceAll(":", "-"),
);
await mkdir(answerDirectory, { recursive: true });
const hashName = "skill-hash.txt";
const readMadeWith = async (directory: string) => {
	const file = join(directory, hashName);
	if (!(await hasPath(file))) return undefined;
	return (await readFile(file, "utf8")).trim();
};
const madeWith = valueByName.answers
	? await readMadeWith(valueByName.answers)
	: await hash(join(skill, "SKILL.md"));
if (madeWith !== undefined) {
	await writeFile(join(answerDirectory, hashName), `${madeWith}\n`);
}

const pi = async (params: PiParams) => {
	const { cwd, model, argumentList } = params;
	const child = spawn(
		"pi",
		[
			...["-p", "--mode", "json", "--model", model, "--no-session"],
			...["-ne", "-ns", "-np", "-nc", "--no-mcp", "--no-approve", "--offline"],
			...argumentList,
		],
		{ cwd, stdio: ["ignore", "pipe", "pipe"] },
	);
	let output = "";
	let error = "";
	child.stdout.on("data", (data) => {
		output += data;
	});
	child.stderr.on("data", (data) => {
		error += data;
	});
	await new Promise((done) => child.on("close", done));
	const messageList = output
		.split("\n")
		.filter((line) => line.startsWith('{"type":"message_end"'))
		.map((line) => JSON.parse(line).message)
		.filter((message) => message.role === "assistant");
	const last = messageList.at(-1);
	if (last?.stopReason !== "stop") {
		throw new Error(`${last?.errorMessage ?? error.slice(-300)}`);
	}
	const partList = messageList.flatMap((message) => message.content);
	const reply: Reply = {
		text: partList
			.filter((part) => part.type === "text")
			.map((part) => part.text)
			.join("\n\n"),
		cost: messageList.reduce((sum, m) => sum + (m.usage?.cost?.total ?? 0), 0),
		readList: partList
			.filter((part) => part.type === "toolCall" && part.name === "read")
			.map((part) => String(part.arguments.path)),
	};
	return reply;
};

const judgePrompt = (item: Case, answer: string) => {
	const fileText = Object.entries(item.fileByName)
		.map(([name, text]) => `<file name="${name}">\n${text}</file>`)
		.join("\n");
	const statementText = Object.entries(item.expect)
		.map(([key, text]) => `- ${key}: ${text}`)
		.join("\n");
	return `You grade the answer of an assistant. Decide for each statement whether it is true for the answer. Judge only what the answer says, not what it could mean. When you are in doubt, it is false.

<request>
${item.prompt}
</request>
${fileText}
<answer>
${answer}
</answer>

<statements>
${statementText}
</statements>

Reply with only one JSON object: a key for each statement, and as its value an object with "quote" (the shortest exact part of the answer that decides it, or "" when there is none) and "pass" (true or false).`;
};

const grade = async (item: Case, params: GradeParams) => {
	const reply = await pi({
		cwd: temp,
		model: params.model,
		argumentList: ["--no-tools", judgePrompt(item, params.answer)],
	});
	const json = reply.text.slice(
		reply.text.indexOf("{"),
		reply.text.lastIndexOf("}") + 1,
	);
	const verdict = JSON.parse(json);
	const pass = Object.fromEntries(
		Object.keys(item.expect).map((key) => {
			if (typeof verdict[key]?.pass !== "boolean") {
				throw new Error(`the judge gave no verdict for ${key}`);
			}
			return [key, verdict[key].pass as boolean];
		}),
	);
	return { pass, verdict, cost: reply.cost };
};

const storedReply = async (file: string): Promise<Reply> => {
	const stored = await readFile(file, "utf8");
	const end = stored.lastIndexOf("\n\n<!-- skill read: ");
	return {
		text: stored.slice(0, end),
		cost: 0,
		readList: stored.slice(end).startsWith("\n\n<!-- skill read: true")
			? ["SKILL.md"]
			: [],
	};
};

const evaluate = async (params: AttemptParams): Promise<Run> => {
	const { item, arm, round } = params;
	const work = join(await mkdtemp(`${temp}/`), "work");
	await mkdir(work);
	for (const [name, text] of Object.entries(item.fileByName)) {
		await mkdir(dirname(join(work, name)), { recursive: true });
		await writeFile(join(work, name), text);
	}
	const reply = valueByName.answers
		? await storedReply(
				join(valueByName.answers, `${item.name}-${arm}-${round}.md`),
			)
		: await pi({
				cwd: work,
				model: valueByName.model,
				argumentList: [
					...["--tools", "read,grep,find,ls"],
					...(arm === "with" ? ["--skill", skill] : []),
					`${item.prompt}\n\nAnswer here in the chat. Do not change any file.`,
				],
			});
	const skillRead = reply.readList.some((path) => path.endsWith("SKILL.md"));
	if (arm === "without" && skillRead) {
		throw new Error("the answer without the skill read a SKILL.md");
	}
	const { pass, verdict, cost } = await grade(item, {
		answer: reply.text,
		model: valueByName.judge,
	});
	const second = valueByName["second-judge"]
		? await grade(item, {
				answer: reply.text,
				model: valueByName["second-judge"],
			})
		: null;
	await writeFile(
		join(answerDirectory, `${item.name}-${arm}-${round}.md`),
		`${reply.text}\n\n<!-- skill read: ${skillRead}\n${JSON.stringify(verdict, null, 1)}\n${JSON.stringify(second?.verdict ?? null, null, 1)}\n-->\n`,
	);
	return {
		case: item,
		arm,
		round,
		pass,
		second: second?.pass ?? null,
		skill_read: skillRead,
		cost: reply.cost + cost + (second?.cost ?? 0),
	};
};

const tryEvaluate = async (params: AttemptParams) => {
	try {
		return await evaluate(params);
	} catch (error) {
		const { item, arm, round } = params;
		console.error(`${item.name} ${arm} ${round}: ${error}`);
		return null;
	}
};

const attempt = async (params: AttemptParams) =>
	(await tryEvaluate(params)) ?? tryEvaluate(params);

const chosen = caseList.filter(
	(c) => !valueByName.case || c.name === valueByName.case,
);
const armList = (["with", "without"] as Arm[]).filter(
	(arm) => !valueByName.arm || arm === valueByName.arm,
);
const roundList = Array.from({ length: repeat }, (_, i) => i + 1);
const queue = chosen.flatMap((item) =>
	armList.flatMap((arm) => roundList.map((round) => ({ item, arm, round }))),
);
const total = queue.length;
const runList: Run[] = [];
const work = async () => {
	for (let next = queue.shift(); next; next = queue.shift()) {
		const run = await attempt(next);
		if (run) runList.push(run);
	}
};
await Promise.all(Array.from({ length: parallel }, work));
await rm(temp, { recursive: true, force: true });
await rm(skillRoot, { recursive: true, force: true });

const share = (list: boolean[]) =>
	list.length === 0
		? null
		: Math.round((100 * list.filter(Boolean).length) / list.length);
const listRunOf = (arm: Arm, name?: string) =>
	runList.filter((r) => r.arm === arm && (!name || r.case.name === name));
const score = (arm: Arm, name?: string) =>
	share(listRunOf(arm, name).flatMap((run) => Object.values(run.pass)));
const scoreOf = (arm: Arm, heldOut: boolean) =>
	share(
		listRunOf(arm)
			.filter((run) => run.case.skill && Boolean(run.case.held_out) === heldOut)
			.flatMap((run) => Object.values(run.pass)),
	);
const control = share(
	listRunOf("with")
		.filter((run) => !run.case.skill)
		.flatMap((run) => [...Object.values(run.pass), !run.skill_read]),
);

const result = {
	at: startedAt,
	note: valueByName.note,
	skill: madeWith ?? null,
	cases: hashText(JSON.stringify(caseList)),
	role,
	model: valueByName.model,
	judge: valueByName.judge,
	repeat: roundList.length,
	missing: total - runList.length,
	cost: Number(runList.reduce((sum, run) => sum + run.cost, 0).toFixed(3)),
	score: {
		known: { with: scoreOf("with", false), without: scoreOf("without", false) },
		held_out: {
			with: scoreOf("with", true),
			without: scoreOf("without", true),
		},
		control,
	},
	trigger: share(
		listRunOf("with")
			.filter((run) => run.case.skill)
			.map((run) => run.skill_read),
	),
	case: Object.fromEntries(
		chosen.map((item) => [
			item.name,
			Object.fromEntries(
				armList.map((arm) => [
					arm,
					{
						skill_read: listRunOf(arm, item.name).filter((r) => r.skill_read)
							.length,
						...Object.fromEntries(
							Object.keys(item.expect).map((key) => [
								key,
								listRunOf(arm, item.name).filter((r) => r.pass[key]).length,
							]),
						),
					},
				]),
			),
		]),
	),
};

const differenceList = runList.flatMap((run) =>
	Object.keys(run.pass)
		.filter((key) => run.second && run.second[key] !== run.pass[key])
		.map(
			(key) =>
				`${run.case.name}-${run.arm}-${run.round} ${key}: judge ${run.pass[key]}, second judge ${run.second?.[key]}`,
		),
);
const judged = runList
	.filter((run) => run.second)
	.flatMap((run) => Object.keys(run.pass)).length;
if (judged > 0) {
	console.log(differenceList.sort().join("\n"));
	console.log({
		second_judge: valueByName["second-judge"],
		verdicts: judged,
		same: `${Math.round((100 * (judged - differenceList.length)) / judged)}%`,
	});
}

const earlierText = (await hasPath(resultFile))
	? await readFile(resultFile, "utf8")
	: "";
const earlierList = earlierText
	.trim()
	.split("\n")
	.filter(Boolean)
	.map((line) => JSON.parse(line));
const before = earlierList.findLast(
	(r) =>
		r.cases === result.cases &&
		r.model === result.model &&
		r.judge === result.judge,
);
if (result.missing > 0) {
	console.error(
		`Not stored: ${result.missing} of ${total} answers are missing.`,
	);
}
if (madeWith === undefined) {
	console.error(
		`Not stored: ${valueByName.answers} has no ${hashName}, so the skill of its answers is not known.`,
	);
}
if (
	valueByName.save &&
	madeWith !== undefined &&
	!valueByName.case &&
	!valueByName.arm &&
	!valueByName.skill &&
	total > 0 &&
	result.missing === 0
) {
	await appendFile(resultFile, `${JSON.stringify(result)}\n`);
}

console.table(
	Object.fromEntries(
		chosen.map((item) => [
			item.name,
			{
				with: score("with", item.name),
				without: score("without", item.name),
				skill_read: `${listRunOf("with", item.name).filter((r) => r.skill_read).length}/${listRunOf("with", item.name).length}`,
			},
		]),
	),
);
console.log({
	score: JSON.stringify(result.score),
	score_before: JSON.stringify(before?.score ?? null),
	trigger: result.trigger,
	missing: result.missing,
	cost: result.cost,
	answers: answerDirectory,
});
