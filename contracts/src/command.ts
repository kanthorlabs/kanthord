import { existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { z } from "zod";
import { errorListOf } from "./error.ts";
import { readDirectory } from "./v1/directory.ts";
import { DirectoryLayoutError } from "./v1/error.ts";
import { newId } from "./v1/id.ts";
import { writeRecord } from "./v1/record.ts";
import { TaskStatus, taskDefinition } from "./v1/task.ts";

const Directory = z.string().min(1);

const Argument = z.union([
	z.tuple([z.literal("validate"), Directory]),
	z.tuple([z.literal("new"), z.literal("task"), Directory]),
]);

type Argument = z.infer<typeof Argument>;

const usage = [
	"Usage:",
	"  validate <directory>   Check a task directory against the contract.",
	"  new task <directory>   Write a new task record into <directory>/input.",
].join("\n");

const nameOfStatus = (status: TaskStatus): string =>
	Object.entries(TaskStatus).find(([, value]) => value === status)?.[0] ?? "";

const report = (error: unknown): number => {
	for (const item of errorListOf(error)) {
		const { file, ...detail } = item.detail;
		const place = file === undefined ? "" : `${file}: `;
		const note =
			Object.keys(detail).length === 0 ? "" : ` ${JSON.stringify(detail)}`;
		console.error(`${place}${item.code}${note}`);
	}
	return 1;
};

const validate = (directory: string): number => {
	const result = readDirectory(directory);
	console.log("The task directory follows the contract.");
	for (const execution of result.executionOutcomeList) {
		console.log(
			`${execution.executionId}: ${execution.outcome === undefined ? "running" : nameOfStatus(execution.outcome)}`,
		);
	}
	if (result.outcome !== undefined) {
		console.log(`Outcome: ${nameOfStatus(result.outcome)}`);
	}
	return 0;
};

const newTask = (directory: string): number => {
	const inputDirectory = join(directory, "input");
	const hasTask =
		existsSync(inputDirectory) &&
		readdirSync(inputDirectory).some((name) => name.startsWith("task_"));
	if (hasTask) {
		throw new DirectoryLayoutError("error.directory.task.already_exists", {
			detail: { file: "input" },
		});
	}
	const id = newId("task");
	mkdirSync(inputDirectory, { recursive: true });
	writeFileSync(
		join(inputDirectory, `${id}.md`),
		writeRecord(taskDefinition, {
			id,
			name: "New task",
			status: TaskStatus.available,
			verification: [],
			requirement: "",
			criterion: "",
		}),
	);
	console.log(join(inputDirectory, `${id}.md`));
	return 0;
};

const run = (argument: Argument): number => {
	try {
		return argument[0] === "validate"
			? validate(argument[1])
			: newTask(argument[2]);
	} catch (error) {
		return report(error);
	}
};

const main = (): number => {
	const argument = Argument.safeParse(
		parseArgs({ allowPositionals: true }).positionals,
	);
	if (!argument.success) {
		console.error(usage);
		return 2;
	}
	return run(argument.data);
};

process.exitCode = main();
