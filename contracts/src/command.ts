import { existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { z } from "zod";
import { readDirectory } from "./v1/directory.ts";
import { newId } from "./v1/id.ts";
import { writeRecord } from "./v1/record.ts";
import { TaskStatus, taskDefinition } from "./v1/task.ts";

const Directory = z.string().min(1);

const Argument = z.union([
	z.tuple([z.literal("validate"), Directory]),
	z.tuple([z.literal("new"), z.literal("task"), Directory]),
]);

const usage = [
	"Usage:",
	"  validate <directory>   Check a task directory against the contract.",
	"  new task <directory>   Write a new task record into <directory>/input.",
].join("\n");

const nameOfStatus = (status: TaskStatus): string =>
	Object.entries(TaskStatus).find(([, value]) => value === status)?.[0] ?? "";

const validate = (directory: string): number => {
	const result = readDirectory(directory);
	for (const fault of result.faultList) {
		console.error(fault);
	}
	if (result.faultList.length > 0) {
		return 1;
	}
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
		console.error("input: The directory already holds a task record.");
		return 1;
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

const argument = Argument.safeParse(
	parseArgs({ allowPositionals: true }).positionals,
);

if (!argument.success) {
	console.error(usage);
	process.exitCode = 2;
} else if (argument.data[0] === "validate") {
	process.exitCode = validate(argument.data[1]);
} else {
	process.exitCode = newTask(argument.data[2]);
}
