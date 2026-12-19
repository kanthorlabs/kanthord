import { MountTarget } from "@kanthord/contracts/src/v1/agent.ts";
import { z } from "zod";
import { imageWorkDirectory } from "./history.ts";

export interface WriterPromptParams {
	name: string;
	statement: string;
}

export const WRITER_MODEL = "anthropic/claude-opus-5-5:high";
export const CRITERION_FILE = "criterion.md";
export const VERIFICATION_FILE = "verification.txt";
export const COMMAND_LIMIT_SECOND = 300;
export const COMMAND_COUNT_LIMIT = 5;

const draftDirectory = MountTarget.directory;
const app = imageWorkDirectory;

const fixedText = [
	"You write two parts of a task record for a coding agent, from the statement of the task and the repository.",
	"",
	`The repository is in ${app}, at the commit where the work starts. Read it as much as you need. Change nothing there: nothing that you change is kept.`,
	"",
	`Write exactly two files into ${draftDirectory}, and nothing else:`,
	"",
	`1. ${draftDirectory}/${CRITERION_FILE}: the criterion of the task, a Markdown text. It says what the result must respect beside what the statement asks: what must not change, the habits of the repository that the change must follow, and what is out of scope. It may name files. It does not repeat the statement, and it has no heading of level 1 or 2.`,
	"",
	`2. ${draftDirectory}/${VERIFICATION_FILE}: from one to ${COMMAND_COUNT_LIMIT} shell commands, one command on each line, with no blank line and no comment line. After a coding agent made its change, a worker runs each command with \`sh -c\` in ${app}, in a fresh container of the same image, with no network and for ${COMMAND_LIMIT_SECOND} seconds at most. A command passes when it exits with 0.`,
	"   - Each command passes when the statement is met.",
	"   - At least one command tests the behaviour that the statement asks for, and so fails on the repository as it is now.",
	"   - A command tests only a behaviour that the statement names, through the names that the statement gives. It is no type check, no lint, no build and no run of a test suite of the repository: a correct change can do more than the statement says, and such a command can fail for it.",
	"   - The test is inside its command: `python3 -c`, `node -e`, or a `printf` that writes a test file, followed by the test command on the same line.",
	"   - A tab is written as `\\t`, and never as a literal tab.",
	"",
	`Do not commit. Look for the task only in ${app} and in this statement: not for its tests, and not for its solution.`,
].join("\n");

export const writerPromptOf = (params: WriterPromptParams): string => {
	const input = z.parse(
		z.object({ name: z.string(), statement: z.string() }),
		params,
	);
	return [
		fixedText,
		"",
		`The name of the task: ${input.name}`,
		"",
		"The statement of the task:",
		"",
		input.statement,
	].join("\n");
};
