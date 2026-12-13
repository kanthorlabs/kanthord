import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
	type Dirent,
	existsSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { errorListOf, KanthordError } from "../../contracts/src/error.ts";
import {
	digit,
	hasText,
	isEvery,
	isSingleLine,
	lowerLetter,
} from "../../contracts/src/text.ts";

class WeeklyError extends KanthordError {}

type Status = "open" | "fixed" | "accepted";

interface Finding {
	title: string;
	status: Status;
	digest: string;
}

type FindingByFile = Record<string, Finding>;

interface Issue {
	title: string;
	body: string;
}

interface SettledText {
	file: string;
	text: string;
}

const stateDirectory = ".dev";
const findingDirectory = join(stateDirectory, "findings");
const probeDirectory = join(stateDirectory, "dbc");
const readmeFile = join(findingDirectory, "README.md");
const settledFile = join(".github", "dbc", "settled.json");
const cellSeparator = "|";
const idSeparator = "-";
const weeklyDirectory = join(stateDirectory, "weekly");
const answerFile = join(weeklyDirectory, "answer.md");
const beforeFile = join(weeklyDirectory, "before.json");
const summaryFile = join(weeklyDirectory, "summary.json");
const bodyFile = join(weeklyDirectory, "body.md");
const workflow = "dbc.yml";
const artifact = "dbc-state";
const label = "dbc-report";
const labelColor = "5319E7";
const labelDescription = "A weekly DbC report. Open means not read yet.";
const statusPrefix = "- Status:";
const titlePrefix = "# ";
const answerLimit = 55000;
const fence = "```";
const mention = "@";
const zeroWidthSpace = "\u200b";
const hourOffset = 7;
const millisecondInHour = 3600000;
const bitInByte = 8;
const bitInCharacter = 6;
const offsetList = [0, 1, 2];
const usage = [
	"Usage:",
	"  node .github/dbc/weekly.ts restore    Get the findings of the last run that passed, and apply .github/dbc/settled.json.",
	"  node .github/dbc/weekly.ts snapshot   Note the findings before the skill runs.",
	"  node .github/dbc/weekly.ts guard      Refuse a result that holds the key of the model provider.",
	"  node .github/dbc/weekly.ts summary    Count what is new, fixed and open.",
	"  node .github/dbc/weekly.ts report     Open the report issue.",
].join("\n");

const Argument = z.tuple([
	z.enum(["restore", "snapshot", "guard", "summary", "report"]),
]);

const Key = z.string().min(1);

const Repository = z.string().min(1);

const RestoreEnvironment = z.object({
	GITHUB_REPOSITORY: Repository,
	GITHUB_REF_NAME: z.string().min(1),
});

const ReportEnvironment = z.object({
	GITHUB_REPOSITORY: Repository,
	GITHUB_RUN_ID: z.string().min(1),
	GITHUB_SERVER_URL: z.string().min(1),
	READER: z.string().min(1),
	RESULT: z.string().min(1),
});
type ReportEnvironment = z.infer<typeof ReportEnvironment>;

const Summary = z.strictObject({
	previousCount: z.int().min(0),
	newList: z.array(z.string()),
	fixedList: z.array(z.string()),
	changedList: z.array(z.string()),
	openList: z.array(z.string()),
	removedList: z.array(z.string()),
	acceptedList: z.array(z.string()),
	reopenedList: z.array(z.string()),
});
type Summary = z.infer<typeof Summary>;

const Day = z.iso.date();

const findingPrefix = "F";
const findingSuffix = ".md";
const slugCharacter = `${lowerLetter}${digit}${idSeparator}`;

const isSlug = (text: string): boolean =>
	text !== "" && isEvery(text, slugCharacter);

const isFindingFile = (name: string): boolean => {
	const stem = name.slice(findingPrefix.length, -findingSuffix.length);
	const dash = stem.indexOf(idSeparator);
	return (
		name.startsWith(findingPrefix) &&
		name.endsWith(findingSuffix) &&
		dash > 0 &&
		isEvery(stem.slice(0, dash), digit) &&
		isSlug(stem.slice(dash + 1))
	);
};

const Reason = z.string().refine((text) => hasText(text) && isSingleLine(text));

const SettledFinding = z.strictObject({
	file: z.string().refine(isFindingFile),
	status: z.enum(["fixed", "accepted"]),
	date: Day,
	reason: Reason,
});
type SettledFinding = z.infer<typeof SettledFinding>;

const RetiredProbe = z.strictObject({
	name: z.string().refine(isSlug),
	date: Day,
	reason: Reason,
});

const isUnique = (nameList: string[]): boolean =>
	new Set(nameList).size === nameList.length;

const Settled = z.strictObject({
	findingList: z
		.array(SettledFinding)
		.refine((list) => isUnique(list.map((item) => item.file))),
	retiredProbeList: z
		.array(RetiredProbe)
		.refine((list) => isUnique(list.map((item) => item.name))),
});
type Settled = z.infer<typeof Settled>;

const Before = z.record(
	z.string(),
	z.strictObject({
		title: z.string(),
		status: z.enum(["open", "fixed", "accepted"]),
		digest: z.string(),
	}),
);

const RunList = z.array(z.looseObject({ databaseId: z.int() }));

const OpenIssueList = z.array(z.looseObject({ number: z.int() }));

const gh = (argumentList: string[]): string => {
	try {
		return execFileSync("gh", argumentList, {
			encoding: "utf8",
			stdio: ["ignore", "pipe", "pipe"],
		});
	} catch (cause) {
		throw new WeeklyError("error.weekly.github.refused", {
			cause,
			detail: { command: argumentList.slice(0, 2).join(" ") },
		});
	}
};

const isAccepted = (argumentList: string[]): boolean => {
	try {
		gh(argumentList);
		return true;
	} catch {
		return false;
	}
};

const keyOf = (): string => {
	const key = Key.safeParse(process.env.ANTHROPIC_API_KEY);
	if (!key.success) {
		throw new WeeklyError("error.weekly.key.missing", {
			detail: { secret: "ANTHROPIC_API_KEY" },
		});
	}
	return key.data;
};

const findingListOf = (): string[] =>
	existsSync(findingDirectory)
		? readdirSync(findingDirectory)
				.filter((name) => name.startsWith("F") && name.endsWith(".md"))
				.sort()
		: [];

const textOf = (name: string): string =>
	readFileSync(join(findingDirectory, name), "utf8");

const lineListOf = (name: string): string[] => textOf(name).split("\n");

const settledStatusList: Status[] = ["fixed", "accepted"];

const statusOf = (name: string): Status => {
	const line =
		lineListOf(name).find((item) => item.startsWith(statusPrefix)) ?? "";
	const text = line.slice(statusPrefix.length).trim();
	return settledStatusList.find((status) => text.startsWith(status)) ?? "open";
};

const titleOf = (name: string): string => {
	const line = lineListOf(name)[0] ?? "";
	return line.startsWith(titlePrefix) ? line.slice(titlePrefix.length) : name;
};

const findingByFileOf = (): FindingByFile =>
	Object.fromEntries(
		findingListOf().map((name) => [
			name,
			{
				title: titleOf(name),
				status: statusOf(name),
				digest: createHash("sha256").update(textOf(name)).digest("hex"),
			},
		]),
	);

const environmentOf = <Shape extends z.ZodRawShape>(
	schema: z.ZodObject<Shape>,
): z.infer<z.ZodObject<Shape>> => {
	const parsed = schema.safeParse(process.env);
	if (!parsed.success) {
		throw new WeeklyError("error.weekly.environment.missing", {
			detail: {
				name: parsed.error.issues.map((issue) => issue.path.join(".")),
			},
		});
	}
	return parsed.data;
};

const emptySettled: Settled = { findingList: [], retiredProbeList: [] };

const jsonOf = (text: string): unknown => {
	try {
		return JSON.parse(text);
	} catch {
		return undefined;
	}
};

const settledOf = (): Settled => {
	if (!existsSync(settledFile)) {
		return emptySettled;
	}
	const parsed = Settled.safeParse(jsonOf(readFileSync(settledFile, "utf8")));
	if (!parsed.success) {
		throw new WeeklyError("error.weekly.settled.invalid", {
			detail: {
				file: settledFile,
				path: parsed.error.issues.map((issue) => issue.path.join(".")),
			},
		});
	}
	return parsed.data;
};

const statusLineOf = (finding: SettledFinding): string =>
	`${statusPrefix} ${finding.status}, ${finding.date}, ${finding.reason}`;

const settledTextOf = (finding: SettledFinding): SettledText => {
	const file = join(findingDirectory, finding.file);
	if (!existsSync(file)) {
		throw new WeeklyError("error.weekly.settled.unknown_finding", {
			detail: { file: finding.file },
		});
	}
	const lineList = lineListOf(finding.file);
	const position = lineList.findIndex((line) => line.startsWith(statusPrefix));
	if (position === -1) {
		throw new WeeklyError("error.weekly.settled.status_missing", {
			detail: { file: finding.file },
		});
	}
	lineList[position] = statusLineOf(finding);
	return { file, text: lineList.join("\n") };
};

const rowPrefixOf = (finding: SettledFinding): string =>
	`${cellSeparator} ${finding.file.slice(0, finding.file.indexOf(idSeparator))} ${cellSeparator}`;

const settledRowOf = (line: string, finding: SettledFinding): string => {
	const row = line.trimEnd();
	const cellText = row.endsWith(cellSeparator)
		? row.slice(0, -cellSeparator.length)
		: row;
	const cellList = cellText.split(cellSeparator);
	cellList[cellList.length - 1] = ` ${finding.status} `;
	return `${cellList.join(cellSeparator)}${cellSeparator}`;
};

const settleReadme = (findingList: SettledFinding[]): void => {
	if (!existsSync(readmeFile)) {
		return;
	}
	const lineList = readFileSync(readmeFile, "utf8")
		.split("\n")
		.map((line) => {
			const finding = findingList.find((item) =>
				line.startsWith(rowPrefixOf(item)),
			);
			return finding === undefined ? line : settledRowOf(line, finding);
		});
	writeFileSync(readmeFile, lineList.join("\n"));
};

const settle = (settled: Settled): void => {
	const textList = settled.findingList.map(settledTextOf);
	for (const item of textList) {
		writeFileSync(item.file, item.text);
	}
	settleReadme(settled.findingList);
	for (const probe of settled.retiredProbeList) {
		rmSync(join(probeDirectory, probe.name), { recursive: true, force: true });
	}
	console.log(
		`Settled ${settled.findingList.length} findings and retired ${settled.retiredProbeList.length} probes, as ${settledFile} says.`,
	);
};

const restore = (): void => {
	const environment = environmentOf(RestoreEnvironment);
	const settled = settledOf();
	const repository = environment.GITHUB_REPOSITORY;
	const runList = RunList.parse(
		JSON.parse(
			gh([
				"run",
				"list",
				"--repo",
				repository,
				"--workflow",
				workflow,
				"--branch",
				environment.GITHUB_REF_NAME,
				"--status",
				"success",
				"--limit",
				"1",
				"--json",
				"databaseId",
			]),
		),
	);
	const run = runList[0];
	const isRestored =
		run !== undefined &&
		isAccepted([
			"run",
			"download",
			String(run.databaseId),
			"--repo",
			repository,
			"--name",
			artifact,
			"--dir",
			stateDirectory,
		]);
	console.log(
		isRestored
			? `The findings of run ${run.databaseId} are in ${stateDirectory}.`
			: "No findings of an earlier run. This run is the base.",
	);
	if (isRestored) {
		settle(settled);
	}
};

const snapshot = (): void => {
	keyOf();
	rmSync(weeklyDirectory, { recursive: true, force: true });
	mkdirSync(weeklyDirectory, { recursive: true });
	writeFileSync(beforeFile, JSON.stringify(findingByFileOf()));
};

const alignedFormListOf = (
	key: Buffer,
	encoding: "base64" | "base64url",
): string[] =>
	offsetList.map((offset) =>
		Buffer.concat([Buffer.alloc(offset), key])
			.toString(encoding)
			.slice(
				Math.ceil((offset * bitInByte) / bitInCharacter),
				Math.floor(((offset + key.length) * bitInByte) / bitInCharacter),
			),
	);

const formListOf = (key: string): string[] => {
	const buffer = Buffer.from(key);
	const hex = buffer.toString("hex");
	return [
		key,
		...alignedFormListOf(buffer, "base64"),
		...alignedFormListOf(buffer, "base64url"),
		hex,
		hex.toUpperCase(),
	];
};

const pathOf = (entry: Dirent): string => join(entry.parentPath, entry.name);

const refuseResult = (code: string, file: string): never => {
	rmSync(stateDirectory, { recursive: true, force: true });
	throw new WeeklyError(code, { detail: { file } });
};

const guard = (): void => {
	const formList = formListOf(keyOf());
	const entryList = existsSync(stateDirectory)
		? readdirSync(stateDirectory, { recursive: true, withFileTypes: true })
		: [];
	const linkedFile = entryList.find(
		(entry) => !(entry.isFile() || entry.isDirectory()),
	);
	if (linkedFile !== undefined) {
		refuseResult("error.weekly.file.not_regular", pathOf(linkedFile));
	}
	const leakedFile = entryList
		.filter((entry) => entry.isFile())
		.map(pathOf)
		.find((file) => {
			const content = readFileSync(file);
			return formList.some((form) => content.includes(form));
		});
	if (leakedFile !== undefined) {
		refuseResult("error.weekly.key.leaked", leakedFile);
	}
};

const summary = (): void => {
	const hasAnswer =
		existsSync(answerFile) && readFileSync(answerFile, "utf8").trim() !== "";
	if (!hasAnswer) {
		throw new WeeklyError("error.weekly.answer.empty", {
			detail: { file: answerFile },
		});
	}
	const before = Before.parse(JSON.parse(readFileSync(beforeFile, "utf8")));
	const after = findingByFileOf();
	const nameList = Object.keys(after);
	const acceptedNameList = nameList.filter(
		(name) =>
			after[name]?.status === "accepted" && before[name]?.status !== "accepted",
	);
	const value: Summary = {
		previousCount: Object.keys(before).length,
		newList: nameList
			.filter(
				(name) =>
					before[name] === undefined && !acceptedNameList.includes(name),
			)
			.map(titleOf),
		fixedList: nameList
			.filter(
				(name) =>
					after[name]?.status === "fixed" &&
					before[name] !== undefined &&
					before[name].status !== "fixed",
			)
			.map(titleOf),
		changedList: nameList
			.filter(
				(name) =>
					after[name]?.status === "open" &&
					before[name]?.status === "open" &&
					before[name].digest !== after[name].digest,
			)
			.map(titleOf),
		reopenedList: nameList
			.filter(
				(name) =>
					after[name]?.status === "open" &&
					before[name] !== undefined &&
					before[name].status !== "open",
			)
			.map(titleOf),
		openList: nameList
			.filter((name) => after[name]?.status === "open")
			.map(titleOf),
		removedList: Object.entries(before)
			.filter(([name]) => after[name] === undefined)
			.map(([, finding]) => finding.title),
		acceptedList: acceptedNameList.map(titleOf),
	};
	writeFileSync(summaryFile, JSON.stringify(value));
	console.log(
		`New: ${value.newList.length}. Fixed: ${value.fixedList.length}. Changed: ${value.changedList.length}. Open: ${value.openList.length}. Removed: ${value.removedList.length}. Accepted: ${value.acceptedList.length}. Reopened: ${value.reopenedList.length}.`,
	);
};

const dateOf = (): string =>
	new Date(Date.now() + hourOffset * millisecondInHour)
		.toISOString()
		.slice(0, 10);

const runUrlOf = (environment: ReportEnvironment): string =>
	`${environment.GITHUB_SERVER_URL}/${environment.GITHUB_REPOSITORY}/actions/runs/${environment.GITHUB_RUN_ID}`;

const unreadLineOf = (numberList: number[]): string[] =>
	numberList.length === 0
		? []
		: [
				`- Report issues that are still open: ${numberList.map((number) => `#${number}`).join(", ")}.`,
			];

const quietOf = (text: string): string =>
	text.split(mention).join(`${mention}${zeroWidthSpace}`);

const sectionOf = (title: string, itemList: string[]): string[] =>
	itemList.length === 0
		? []
		: ["", `**${title}**`, "", ...itemList.map((item) => `- ${quietOf(item)}`)];

const removedPartOf = (count: number): string =>
	count === 0 ? "" : `, ${count} removed`;

const acceptedPartOf = (count: number): string =>
	count === 0 ? "" : `, ${count} accepted`;

const reopenedPartOf = (count: number): string =>
	count === 0 ? "" : `, ${count} reopened`;

const closedOf = (text: string): string => {
	const fenceCount = text
		.split("\n")
		.filter((line) => line.trimStart().startsWith(fence)).length;
	return fenceCount % 2 === 0 ? text : `${text}\n${fence}`;
};

const answerOf = (): string => {
	const answer = quietOf(readFileSync(answerFile, "utf8").trim());
	return answer.length > answerLimit
		? `${closedOf(answer.slice(0, answerLimit))}\n\nThe report is cut here. The whole text is in the artifact of the run.`
		: answer;
};

const failedIssueOf = (
	environment: ReportEnvironment,
	numberList: number[],
): Issue => ({
	title: `DbC report ${dateOf()}: the run failed`,
	body: [
		`@${environment.READER}: the weekly DbC run failed, so there is no report this week. Open the run, find the step that failed, and close this issue when it is handled.`,
		"",
		`- Run: ${runUrlOf(environment)}`,
		...unreadLineOf(numberList),
		"",
	].join("\n"),
});

const passedIssueOf = (
	environment: ReportEnvironment,
	numberList: number[],
): Issue => {
	const value = Summary.parse(JSON.parse(readFileSync(summaryFile, "utf8")));
	const baseLineList =
		value.previousCount === 0
			? [
					"- No findings of an earlier run were there. This report is the base, so every finding counts as new.",
				]
			: [];
	return {
		title: `DbC report ${dateOf()}: ${value.newList.length} new, ${value.fixedList.length} fixed, ${value.changedList.length} changed, ${value.openList.length} open${acceptedPartOf(value.acceptedList.length)}${reopenedPartOf(value.reopenedList.length)}${removedPartOf(value.removedList.length)}`,
		body: [
			`@${environment.READER}: read this report, then close this issue. An open report issue means that the report is not read yet.`,
			"",
			`- Run: ${runUrlOf(environment)}`,
			`- New: ${value.newList.length}. Fixed: ${value.fixedList.length}. Changed: ${value.changedList.length}. Open: ${value.openList.length}. Accepted: ${value.acceptedList.length}.`,
			...unreadLineOf(numberList),
			...baseLineList,
			...sectionOf("New this week", value.newList),
			...sectionOf("Fixed since the last report", value.fixedList),
			...sectionOf(
				"Reopened: a finding that was fixed or accepted is open again",
				value.reopenedList,
			),
			...sectionOf("Open, with new rows this week", value.changedList),
			...sectionOf(
				"Accepted as it is: a ruling settles the finding with no fix",
				value.acceptedList,
			),
			...sectionOf(
				"Removed without a fix: the skill keeps a finding file until it is fixed, so check the run",
				value.removedList,
			),
			"",
			"---",
			"",
			answerOf(),
			"",
			"---",
			"",
			"The finding files and the probe files are in the artifact of the run:",
			"",
			`\`gh run download ${environment.GITHUB_RUN_ID} --repo ${environment.GITHUB_REPOSITORY} --name ${artifact} --dir .dev/dbc-report\``,
			"",
		].join("\n"),
	};
};

const report = (): void => {
	const environment: ReportEnvironment = environmentOf(ReportEnvironment);
	const repository = environment.GITHUB_REPOSITORY;
	gh([
		"label",
		"create",
		label,
		"--repo",
		repository,
		"--color",
		labelColor,
		"--description",
		labelDescription,
		"--force",
	]);
	const numberList = OpenIssueList.parse(
		JSON.parse(
			gh([
				"issue",
				"list",
				"--repo",
				repository,
				"--label",
				label,
				"--state",
				"open",
				"--json",
				"number",
			]),
		),
	).map((issue) => issue.number);
	const hasPassed = environment.RESULT === "success" && existsSync(summaryFile);
	const issue = hasPassed
		? passedIssueOf(environment, numberList)
		: failedIssueOf(environment, numberList);
	const assigneeList = isAccepted([
		"api",
		`repos/${repository}/assignees/${environment.READER}`,
		"--silent",
	])
		? ["--assignee", environment.READER]
		: [];
	mkdirSync(weeklyDirectory, { recursive: true });
	writeFileSync(bodyFile, issue.body);
	console.log(
		gh([
			"issue",
			"create",
			"--repo",
			repository,
			"--title",
			issue.title,
			"--body-file",
			bodyFile,
			"--label",
			label,
			...assigneeList,
		]).trim(),
	);
};

const commandByName = { restore, snapshot, guard, summary, report };

const fail = (error: unknown): number => {
	for (const item of errorListOf(error)) {
		console.error(`${item.code} ${JSON.stringify(item.detail)}`);
	}
	return 1;
};

const main = (): number => {
	const argument = Argument.safeParse(process.argv.slice(2));
	if (!argument.success) {
		console.error(usage);
		return 2;
	}
	try {
		commandByName[argument.data[0]]();
		return 0;
	} catch (error) {
		return fail(error);
	}
};

process.exitCode = main();
