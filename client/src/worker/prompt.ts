import { MountTarget } from "@kanthord/contracts/src/v1/agent.ts";
import type { Task } from "@kanthord/contracts/src/v1/task.ts";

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

export const promptOf = (task: Task): string =>
	[
		`You work on one task, in the Git repository at ${directory}. When you finish, the worker runs the verification of the task in ${directory}, in the same container.`,
		"",
		`# Task: ${task.name}`,
		"",
		...sectionOf("Requirement", task.requirement),
		...sectionOf("Criterion", task.criterion),
		...verificationOf(task.verification),
		"# Output file",
		"",
		`Before your last answer, write the file ${outputPath} in this form. Keep every heading, and leave a section empty when it has nothing to say.`,
		"",
		...outputFormList,
		"",
		"When Remaining or Blocker is not empty, the worker runs no verification, and the task waits for its giver.",
	].join("\n");
