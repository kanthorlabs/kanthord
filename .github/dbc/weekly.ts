import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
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

class WeeklyError extends KanthordError {}

type Status = "open" | "fixed";

interface Finding {
	status: Status;
	digest: string;
}

type FindingByFile = Record<string, Finding>;

interface Issue {
	title: string;
	body: string;
}

const stateDirectory = ".dev";
const findingDirectory = join(stateDirectory, "findings");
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
const hourOffset = 7;
const millisecondInHour = 3600000;
const usage = [
	"Usage:",
	"  node .github/dbc/weekly.ts restore    Get the findings of the last run that passed.",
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
});
type Summary = z.infer<typeof Summary>;

const Before = z.record(
	z.string(),
	z.strictObject({ status: z.enum(["open", "fixed"]), digest: z.string() }),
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

const statusOf = (name: string): Status => {
	const line =
		lineListOf(name).find((item) => item.startsWith(statusPrefix)) ?? "";
	return line.slice(statusPrefix.length).trim().startsWith("fixed")
		? "fixed"
		: "open";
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
				status: statusOf(name),
				digest: createHash("sha256").update(textOf(name)).digest("hex"),
			},
		]),
	);

const restore = (): void => {
	const repository = Repository.safeParse(process.env.GITHUB_REPOSITORY);
	if (!repository.success) {
		throw new WeeklyError("error.weekly.environment.missing", {
			detail: { name: "GITHUB_REPOSITORY" },
		});
	}
	const runList = RunList.parse(
		JSON.parse(
			gh([
				"run",
				"list",
				"--repo",
				repository.data,
				"--workflow",
				workflow,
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
			repository.data,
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
};

const snapshot = (): void => {
	keyOf();
	rmSync(weeklyDirectory, { recursive: true, force: true });
	mkdirSync(weeklyDirectory, { recursive: true });
	writeFileSync(beforeFile, JSON.stringify(findingByFileOf()));
};

const formListOf = (key: string): string[] => [
	key,
	Buffer.from(key).toString("base64"),
	Buffer.from(key).toString("base64url"),
	Buffer.from(key).toString("hex"),
];

const guard = (): void => {
	const formList = formListOf(keyOf());
	const leakedFile = existsSync(stateDirectory)
		? readdirSync(stateDirectory, { recursive: true, withFileTypes: true })
				.filter((entry) => entry.isFile())
				.map((entry) => join(entry.parentPath, entry.name))
				.find((file) => {
					const content = readFileSync(file);
					return formList.some((form) => content.includes(form));
				})
		: undefined;
	if (leakedFile !== undefined) {
		rmSync(stateDirectory, { recursive: true, force: true });
		throw new WeeklyError("error.weekly.key.leaked", {
			detail: { file: leakedFile },
		});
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
	const fixedNameList = nameList.filter(
		(name) =>
			after[name]?.status === "fixed" && before[name]?.status === "open",
	);
	const value: Summary = {
		previousCount: Object.keys(before).length,
		newList: nameList.filter((name) => before[name] === undefined).map(titleOf),
		fixedList: fixedNameList.map(titleOf),
		changedList: nameList
			.filter(
				(name) =>
					before[name] !== undefined &&
					!fixedNameList.includes(name) &&
					before[name].digest !== after[name]?.digest,
			)
			.map(titleOf),
		openList: nameList
			.filter((name) => after[name]?.status === "open")
			.map(titleOf),
	};
	writeFileSync(summaryFile, JSON.stringify(value));
	console.log(
		`New: ${value.newList.length}. Fixed: ${value.fixedList.length}. Changed: ${value.changedList.length}. Open: ${value.openList.length}.`,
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

const sectionOf = (title: string, itemList: string[]): string[] =>
	itemList.length === 0
		? []
		: ["", `**${title}**`, "", ...itemList.map((item) => `- ${item}`)];

const answerOf = (): string => {
	const answer = readFileSync(answerFile, "utf8").trim();
	return answer.length > answerLimit
		? `${answer.slice(0, answerLimit)}\n\nThe report is cut here. The whole text is in the artifact of the run.`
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
		title: `DbC report ${dateOf()}: ${value.newList.length} new, ${value.fixedList.length} fixed, ${value.changedList.length} changed, ${value.openList.length} open`,
		body: [
			`@${environment.READER}: read this report, then close this issue. An open report issue means that the report is not read yet.`,
			"",
			`- Run: ${runUrlOf(environment)}`,
			`- New: ${value.newList.length}. Fixed: ${value.fixedList.length}. Changed: ${value.changedList.length}. Open: ${value.openList.length}.`,
			...unreadLineOf(numberList),
			...baseLineList,
			...sectionOf("New this week", value.newList),
			...sectionOf("Fixed since the last report", value.fixedList),
			...sectionOf("Open, with new rows this week", value.changedList),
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
	const parsed = ReportEnvironment.safeParse(process.env);
	if (!parsed.success) {
		throw new WeeklyError("error.weekly.environment.missing", {
			detail: {
				name: parsed.error.issues.map((issue) => issue.path.join(".")),
			},
		});
	}
	const environment = parsed.data;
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
