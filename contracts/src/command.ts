import type { Stats } from "node:fs";
import { lstat, mkdir, readdir, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { errorListOf } from "./error.ts";
import { toLine } from "./text.ts";
import { readDirectory } from "./v1/directory.ts";
import { DirectoryLayoutError } from "./v1/error.ts";
import { newId } from "./v1/id.ts";
import { recordFile, runtimeFile } from "./v1/layout.ts";
import type { Outcome } from "./v1/outcome.ts";
import {
	coderOutputDefinition,
	FileOutputSource,
	OutputVerdict,
} from "./v1/output.ts";
import { writeRecord } from "./v1/record.ts";
import { writeRuntime } from "./v1/runtime.ts";
import { TaskStatus, taskDefinition } from "./v1/task.ts";

const Root = z
	.string()
	.min(1)
	.refine((text) => !text.startsWith("-"));

const Argument = z.union([
	z.tuple([z.literal("validate"), Root]),
	z.tuple([z.literal("validate-output"), Root, Root]),
	z.tuple([z.literal("new"), z.literal("task"), Root]),
]);

type Argument = z.infer<typeof Argument>;

interface SystemError {
	code: string;
}

interface Draft {
	id: string;
	record: string;
	runtime: string;
}

const taskTable = "task";
const existingNameReason = "EEXIST";

const usage = [
	"Usage:",
	"  validate <root>                          Check a root against the contract.",
	"  validate-output <directory> <pathname>   Print the output verdict of the output file <pathname> below <directory>.",
	"  new task <root>                          Add a new task to <root>/task.",
].join("\n");

const nameOfStatus = (status: TaskStatus): string =>
	Object.entries(TaskStatus).find(([, value]) => value === status)?.[0] ?? "";

const nameOfOutcome = (outcome: Outcome | undefined): string =>
	outcome === undefined ? "running" : nameOfStatus(outcome);

const report = (error: unknown): number => {
	for (const item of errorListOf(error)) {
		const { file, ...detail } = item.detail;
		const place = file === undefined ? "" : `${toLine(String(file))}: `;
		const note =
			Object.keys(detail).length === 0
				? ""
				: ` ${toLine(JSON.stringify(detail))}`;
		console.error(`${place}${item.code}${note}`);
	}
	return 1;
};

const validate = async (root: string): Promise<number> => {
	const result = await readDirectory(root);
	const lineList = result.taskResultList.flatMap((taskResult) => [
		`${taskResult.taskId}: ${nameOfStatus(taskResult.status)}`,
		...taskResult.executionOutcomeList.map(
			(execution) =>
				`${execution.executionId}: ${nameOfOutcome(execution.outcome)}`,
		),
	]);
	console.log(["The root follows the contract.", ...lineList].join("\n"));
	return 0;
};

const nameOfVerdict = (verdict: OutputVerdict): string =>
	Object.entries(OutputVerdict).find(([, value]) => value === verdict)?.[0] ??
	"";

const validateOutput = async (
	directory: string,
	pathname: string,
): Promise<number> => {
	const source = new FileOutputSource(coderOutputDefinition, directory);
	const check = await source.check(pathname);
	console.log(nameOfVerdict(check.verdict));
	return check.verdict === OutputVerdict.incorrect
		? report(new AggregateError(check.errors))
		: 0;
};

const isSystemError = (error: unknown): error is SystemError =>
	error instanceof Error && "code" in error && typeof error.code === "string";

const reasonOf = (error: unknown): string =>
	isSystemError(error) ? error.code : "";

const statOf = async (path: string): Promise<Stats | undefined> => {
	try {
		return await lstat(path);
	} catch {
		return undefined;
	}
};

const refusalCodeOf = (stat: Stats | undefined): string | undefined => {
	if (stat === undefined) {
		return "error.directory.task.not_created";
	}
	if (stat.isSymbolicLink()) {
		return "error.directory.task.symbolic_link";
	}
	return stat.isDirectory()
		? undefined
		: "error.directory.task.not_a_directory";
};

const makeTable = async (tableDirectory: string): Promise<unknown> => {
	try {
		await mkdir(tableDirectory, { recursive: true });
		return undefined;
	} catch (cause) {
		return cause;
	}
};

const isOtherFormOfTable = (name: string): boolean =>
	name !== taskTable && name.toUpperCase().toLowerCase() === taskTable;

const readRootNameList = async (root: string): Promise<string[]> => {
	try {
		return await readdir(root);
	} catch {
		return [];
	}
};

const createTable = async (root: string): Promise<string> => {
	const tableDirectory = join(root, taskTable);
	if ((await readRootNameList(root)).some(isOtherFormOfTable)) {
		throw new DirectoryLayoutError("error.directory.task.not_created", {
			detail: { file: taskTable, reason: existingNameReason },
		});
	}
	const cause = await makeTable(tableDirectory);
	const code = refusalCodeOf(await statOf(tableDirectory));
	if (code !== undefined) {
		throw new DirectoryLayoutError(code, {
			cause,
			detail: { file: taskTable, reason: reasonOf(cause) },
		});
	}
	if (!(await readdir(root)).includes(taskTable)) {
		throw new DirectoryLayoutError("error.directory.task.not_created", {
			detail: { file: taskTable, reason: existingNameReason },
		});
	}
	return tableDirectory;
};

const writeTask = async (
	tableDirectory: string,
	draft: Draft,
): Promise<string> => {
	const draftDirectory = join(tableDirectory, `.${draft.id}`);
	const recordDirectory = join(tableDirectory, draft.id);
	await mkdir(draftDirectory);
	await writeFile(join(draftDirectory, recordFile), draft.record);
	await writeFile(join(draftDirectory, runtimeFile), draft.runtime);
	await rename(draftDirectory, recordDirectory);
	return join(recordDirectory, recordFile);
};

const newTask = async (root: string): Promise<number> => {
	const tableDirectory = await createTable(root);
	const id = newId("task");
	const draft = {
		id,
		record: writeRecord(taskDefinition, {
			id,
			name: "New task",
			verification: [],
			requirement: null,
			criterion: null,
		}),
		runtime: writeRuntime({ status: TaskStatus.pending, message: [] }),
	};
	try {
		console.log(await writeTask(tableDirectory, draft));
		return 0;
	} catch (cause) {
		throw new DirectoryLayoutError("error.directory.record.not_created", {
			cause,
			detail: { file: `${taskTable}/${id}`, reason: reasonOf(cause) },
		});
	}
};

const handle = (argument: Argument): Promise<number> => {
	if (argument[0] === "validate") {
		return validate(argument[1]);
	}
	if (argument[0] === "validate-output") {
		return validateOutput(argument[1], argument[2]);
	}
	return newTask(argument[2]);
};

const run = async (argument: Argument): Promise<number> => {
	try {
		return await handle(argument);
	} catch (error) {
		return report(error);
	}
};

const main = async (): Promise<number> => {
	const argument = Argument.safeParse(process.argv.slice(2));
	if (!argument.success) {
		console.error(usage);
		return 2;
	}
	return run(argument.data);
};

process.exitCode = await main();
