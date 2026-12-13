import { KanthordError } from "@kanthord/contracts/src/error.ts";
import { toLine } from "@kanthord/contracts/src/text.ts";
import { MountTarget } from "@kanthord/contracts/src/v1/agent.ts";
import { PrState } from "@kanthord/contracts/src/v1/git-host.ts";
import { Task } from "@kanthord/contracts/src/v1/task.ts";
import { z } from "zod";
import { type LeftEntry, notADescendantReason, State } from "./state.ts";

export const outputPathname = "output.md";

const outputPath = `${MountTarget.output}/${outputPathname}`;
const directory = MountTarget.directory;

const sectionOf = (heading: string, text: string | null): string[] =>
	text === null ? [] : [`## ${heading}`, "", text, ""];

const verificationOf = (commandList: string[]): string[] => [
	"## Verification",
	"",
	...(commandList.length === 0
		? ["The task has no command. The worker reads the output file only."]
		: [
				`The task passes when each of these commands exits with 0 in ${directory}:`,
				"",
				...commandList.map((command) => `- ${command}`),
			]),
	"",
];

const outputFormList = [
	"---",
	"version: 1",
	"---",
	"",
	"## Summary",
	"",
	"What you did.",
	"",
	"## Decision",
	"",
	"- one-way: a decision that is costly to undo",
	"- two-way: a decision that one small change undoes",
	"",
	"## Remaining",
	"",
	"What is left to do.",
	"",
	"## Blocker",
	"",
	"What stops you, and what you need.",
	"",
	"## Suggestion",
	"",
	"What a follow-up task should do.",
];

const Failure = z.instanceof(KanthordError);
const FailureList = z.array(Failure);

export const promptOf = (value: Task): string => {
	const task = z.parse(Task, value);
	return [
		`You work on one task, in the Git repository at ${directory}. When you finish, the worker runs the verification of the task in ${directory}, in the same container.`,
		"",
		`# Task: ${task.name}`,
		"",
		...sectionOf("Requirement", task.requirement),
		...sectionOf("Criterion", task.criterion),
		...verificationOf(task.verification),
		"# Commit",
		"",
		`Commit your work in ${directory} with Git before your last answer. Commit each change that belongs to the task. Remove each file that does not, or ignore it in a .gitignore that you commit. The worker checks that ${directory} holds no change that is not committed before it runs the verification.`,
		"",
		"# Output file",
		"",
		`Before your last answer, write the file ${outputPath} in this form. Keep every heading, and leave a section empty when it has nothing to say.`,
		"",
		...outputFormList,
		"",
		"When Remaining or Blocker is not empty, the worker runs no verification, and the task waits for its giver.",
	].join("\n");
};

export const errorLineOf = (value: KanthordError): string => {
	const error = z.parse(Failure, value);
	return Object.keys(error.detail).length === 0
		? error.code
		: `${error.code} ${toLine(JSON.stringify(error.detail))}`;
};

export const outputSendBackOf = (errorList: KanthordError[]): string =>
	[
		`The output file ${outputPath} does not follow its form. Fix it, keep every heading, and give your last answer again. Each line is one error:`,
		"",
		...z
			.parse(FailureList, errorList)
			.map((error) => `- ${errorLineOf(error)}`),
	].join("\n");

const leftLineOf = (left: LeftEntry): string =>
	toLine(
		left.rule === ""
			? left.entry
			: `${left.entry}, ignored by ${left.rule}, which is not committed`,
	);

const moreOf = (state: State): string[] => {
	const count = state.leftCount - state.leftList.length;
	return count > 0 ? ["", `and ${count} more`] : [];
};

const unreadableLineOf = (reason: string, commit: string): string =>
	reason === notADescendantReason
		? `HEAD is not a descendant of the commit of the task, ${commit}. Put your commits back on top of it.`
		: toLine(`The repository at ${directory} cannot be read: ${reason}`);

export const stateSendBackOf = (value: State, position: string): string => {
	const state = z.parse(State, value);
	const commit = z.parse(z.string(), position);
	if (state.reason !== undefined) {
		return [
			`The working directory ${directory} cannot be checked. Repair it, and give your last answer again:`,
			"",
			`- ${unreadableLineOf(state.reason, commit)}`,
		].join("\n");
	}
	return [
		`The working directory ${directory} holds changes that are not committed. Commit each one that belongs to the task, and remove or ignore each one that does not. Then give your last answer again. Each line is one path, as \`git status --porcelain\` prints it:`,
		"",
		...state.leftList.map((left) => `- ${leftLineOf(left)}`),
		...moreOf(state),
	].join("\n");
};

const VerificationResult = z.object({
	command: z.string(),
	exitCode: z.number(),
});
export type VerificationResult = z.infer<typeof VerificationResult>;

const RoundPr = z.object({
	link: z.string(),
	state: z.enum(PrState),
});
export type RoundPr = z.infer<typeof RoundPr>;

const RoundState = z.object({
	message: z.string(),
	verification: z.array(z.string()),
	resultList: z.array(VerificationResult),
	pr: RoundPr.optional(),
});
export type RoundState = z.infer<typeof RoundState>;

const terminalStateList: PrState[] = [PrState.merged, PrState.closed];

const resultLineOf = (
	command: string,
	resultList: VerificationResult[],
): string => {
	const result = resultList.find((item) => item.command === command);
	return toLine(
		result === undefined
			? `- ${command}: not run`
			: `- ${command}: exit code ${result.exitCode}`,
	);
};

const prLineListOf = (pr: RoundPr | undefined): string[] => {
	if (pr === undefined) {
		return ["The worker has made no pull request yet."];
	}
	const line = `The pull request ${pr.link} is ${pr.state}.`;
	return terminalStateList.includes(pr.state)
		? [
				`${line} The worker publishes no new commit of this execution. Answer the message, and do not commit a change: a commit ends the execution as blocked.`,
			]
		: [
				`${line} When the verification passes, the worker pushes your new commits to it.`,
			];
};

export const roundPromptOf = (value: RoundState): string => {
	const state = z.parse(RoundState, value);
	return [
		"A person sent you a message about the task while the worker ran it. Read the message below and do what it asks. When it asks a question, answer it in your last answer.",
		"",
		"# State of the work",
		"",
		...(state.verification.length === 0
			? ["The task has no verification command."]
			: [
					"The last verification of the task:",
					"",
					...state.verification.map((command) =>
						resultLineOf(command, state.resultList),
					),
				]),
		"",
		...prLineListOf(state.pr),
		"",
		"# What to do",
		"",
		`Commit each change in ${directory} with Git before your last answer, and write the file ${outputPath} again in its form. The worker then checks your work, runs the verification of the task again and publishes it.`,
		"",
		"# Message",
		"",
		state.message,
	].join("\n");
};
