import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import {
	artifact,
	beforeFile,
	environmentOf,
	findingByFileOf,
	gh,
	isAccepted,
	Repository,
	titleOf,
	WeeklyError,
	weeklyDirectory,
} from "./finding.ts";

interface Issue {
	title: string;
	body: string;
}

const answerFile = join(weeklyDirectory, "answer.md");
const summaryFile = join(weeklyDirectory, "summary.json");
const bodyFile = join(weeklyDirectory, "body.md");
const label = "dbc-report";
const labelColor = "5319E7";
const labelDescription = "A weekly DbC report. Open means not read yet.";
const answerLimit = 55000;
const fence = "```";
const mention = "@";
const zeroWidthSpace = "\u200b";
const hourOffset = 7;
const millisecondInHour = 3600000;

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

const Before = z.record(
	z.string(),
	z.strictObject({
		title: z.string(),
		status: z.enum(["open", "fixed", "accepted"]),
		digest: z.string(),
	}),
);

const OpenIssueList = z.array(z.looseObject({ number: z.int() }));

export const summary = (): void => {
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

export const report = (): void => {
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
