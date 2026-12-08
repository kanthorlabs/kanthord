import {
	type Dirent,
	existsSync,
	lstatSync,
	readdirSync,
	readFileSync,
	type Stats,
} from "node:fs";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { errorListOf, type KanthordError, throwAny } from "../error.ts";
import { DirectoryLayoutError, RecordLinkError } from "./error.ts";
import { type Evidence, evidenceDefinition } from "./evidence.ts";
import { type Execution, executionDefinition } from "./execution.ts";
import { type Outcome, outcomeOf } from "./outcome.ts";
import { type RecordDefinition, readRecord } from "./record.ts";
import { type Task, TaskStatus, taskDefinition } from "./task.ts";
import { isWebUrl } from "./url.ts";

export interface ExecutionOutcome {
	executionId: string;
	outcome: Outcome | undefined;
}

export interface DirectoryResult {
	executionOutcomeList: ExecutionOutcome[];
	outcome: Outcome | undefined;
}

interface Identified {
	id: string;
}

interface RecordFileParams<Row> {
	definition: RecordDefinition<Row>;
	directory: string;
	file: string;
	errorList: KanthordError[];
}

interface LayoutParams {
	directory: string;
	errorList: KanthordError[];
}

interface OutputParams {
	directory: string;
	task: Task | undefined;
	nameList: string[];
	errorList: KanthordError[];
}

interface EvidenceParams {
	directory: string;
	task: Task | undefined;
	nameList: string[];
	executionList: Execution[];
	evidenceList: Evidence[];
	errorList: KanthordError[];
}

interface FileParams {
	directory: string;
	entryList: Dirent[];
	executionList: Execution[];
	evidenceList: Evidence[];
}

interface SystemError {
	code: string;
}

type Kind = "missing" | "directory" | "symbolic_link" | "other";

const statOf = (path: string): Stats | undefined => {
	try {
		return lstatSync(path, { throwIfNoEntry: false });
	} catch {
		return undefined;
	}
};

const kindOf = (path: string): Kind => {
	const stat = statOf(path);
	if (stat === undefined) {
		return "missing";
	}
	if (stat.isSymbolicLink()) {
		return "symbolic_link";
	}
	return stat.isDirectory() ? "directory" : "other";
};

const reasonByKind: Record<Kind, string | undefined> = {
	missing: undefined,
	directory: undefined,
	symbolic_link: "symbolic_link",
	other: "not_a_directory",
};

const isDirectory = (name: string, params: LayoutParams): boolean => {
	const kind = kindOf(join(params.directory, name));
	const reason = reasonByKind[kind];
	if (reason !== undefined) {
		params.errorList.push(
			new DirectoryLayoutError(
				`error.directory.${name.slice(name.lastIndexOf("/") + 1)}.${reason}`,
				{ detail: { file: name } },
			),
		);
	}
	return kind === "directory";
};

const isSystemError = (error: unknown): error is SystemError =>
	error instanceof Error &&
	"syscall" in error &&
	"code" in error &&
	typeof error.code === "string";

const entryListOf = <Entry>(
	name: string,
	read: (path: string) => Entry[],
	params: LayoutParams,
): Entry[] => {
	if (!isDirectory(name, params)) {
		return [];
	}
	try {
		return read(join(params.directory, name));
	} catch (cause) {
		params.errorList.push(
			new DirectoryLayoutError(
				`error.directory.${name.slice(name.lastIndexOf("/") + 1)}.unreadable`,
				{
					cause,
					detail: {
						file: name,
						reason: isSystemError(cause) ? cause.code : "",
					},
				},
			),
		);
		return [];
	}
};

const nameListOf = (name: string, params: LayoutParams): string[] =>
	entryListOf(name, (path) => readdirSync(path).sort(), params);

const isRecordOf = (entity: string, name: string): boolean =>
	name.startsWith(`${entity}_`) && name.endsWith(".md");

const errorListOfRead = (error: unknown): KanthordError[] =>
	isSystemError(error)
		? [
				new DirectoryLayoutError("error.directory.record.unreadable", {
					detail: { reason: error.code },
				}),
			]
		: errorListOf(error);

const readRow = <Row extends Identified>(
	params: RecordFileParams<Row>,
): Row | undefined => {
	const path = join(params.directory, params.file);
	try {
		return readRecord(params.definition, readFileSync(path, "utf8"));
	} catch (error) {
		params.errorList.push(
			...errorListOfRead(error).map((item) =>
				Object.assign(item, { detail: { file: params.file, ...item.detail } }),
			),
		);
		return undefined;
	}
};

const readRecordFile = <Row extends Identified>(
	params: RecordFileParams<Row>,
): Row | undefined => {
	const scope = `error.${params.definition.entity}`;
	const path = join(params.directory, params.file);
	const name = params.file.slice(params.file.lastIndexOf("/") + 1, -3);
	if (!lstatSync(path).isFile()) {
		params.errorList.push(
			new DirectoryLayoutError("error.directory.record.not_a_file", {
				detail: { file: params.file },
			}),
		);
		return undefined;
	}
	const row = readRow(params);
	if (row !== undefined && row.id !== name) {
		params.errorList.push(
			new RecordLinkError(`${scope}.id.file_name_mismatch`, {
				detail: { file: params.file },
			}),
		);
		return undefined;
	}
	return row;
};

const readTask = (
	directory: string,
	errorList: KanthordError[],
): Task | undefined => {
	const nameList = nameListOf("input", { directory, errorList });
	const taskNameList = nameList.filter((name) => isRecordOf("task", name));
	const unknownNameList = nameList.filter(
		(name) => !taskNameList.includes(name),
	);
	for (const name of unknownNameList) {
		errorList.push(
			new DirectoryLayoutError("error.directory.input.unknown_file", {
				detail: { file: `input/${name}` },
			}),
		);
	}
	if (taskNameList.length !== 1) {
		errorList.push(
			new DirectoryLayoutError("error.directory.task.not_single", {
				detail: { file: "input", count: taskNameList.length },
			}),
		);
		return undefined;
	}
	return readRecordFile({
		definition: taskDefinition,
		directory,
		file: `input/${taskNameList[0]}`,
		errorList,
	});
};

const isInside = (parent: string, child: string): boolean => {
	const path = relative(parent, child);
	return path !== "" && !isAbsolute(path) && path.split(sep)[0] !== "..";
};

const isSymbolicLink = (path: string): boolean =>
	kindOf(path) === "symbolic_link";

const hasSymbolicLink = (base: string, target: string): boolean => {
	const partList = ["file", ...relative(join(base, "file"), target).split(sep)];
	const pathList = partList.map((_part, position) =>
		join(base, ...partList.slice(0, position + 1)),
	);
	return pathList.some(isSymbolicLink);
};

const linkErrorCodeOf = (
	outputDirectory: string,
	target: string,
): string | undefined => {
	if (!isInside(join(outputDirectory, "file"), target)) {
		return "error.evidence.link.outside_file_directory";
	}
	if (hasSymbolicLink(outputDirectory, target)) {
		return "error.evidence.link.symbolic_link";
	}
	return existsSync(target) && lstatSync(target).isFile()
		? undefined
		: "error.evidence.link.missing_file";
};

const checkLink = (evidence: Evidence, params: EvidenceParams): void => {
	if (evidence.link === undefined || isWebUrl(evidence.link)) {
		return;
	}
	const detail = { file: `output/${evidence.id}.md`, link: evidence.link };
	const outputDirectory = resolve(params.directory, "output");
	const target = resolve(outputDirectory, evidence.link);
	const code = linkErrorCodeOf(outputDirectory, target);
	if (code !== undefined) {
		params.errorList.push(new RecordLinkError(code, { detail }));
	}
};

const ownerErrorListOf = (
	evidence: Evidence,
	execution: Execution | undefined,
): KanthordError[] => {
	if (execution === undefined) {
		return [
			new RecordLinkError("error.evidence.execution_id.unknown", {
				detail: { file: `output/${evidence.id}.md` },
			}),
		];
	}
	if (
		execution.evidence.includes(evidence.id) ||
		execution.ended_at === undefined
	) {
		return [];
	}
	return [
		new RecordLinkError("error.execution.evidence.unlisted", {
			detail: { file: `output/${execution.id}.md`, evidence: evidence.id },
		}),
	];
};

const checkExecutionOf = (evidence: Evidence, params: EvidenceParams): void => {
	const execution = params.executionList.find(
		(candidate) => candidate.id === evidence.execution_id,
	);
	const otherList = params.executionList.filter(
		(other) => other !== execution && other.evidence.includes(evidence.id),
	);
	params.errorList.push(...ownerErrorListOf(evidence, execution));
	for (const other of otherList) {
		params.errorList.push(
			new RecordLinkError("error.execution.evidence.belongs_to_other", {
				detail: { file: `output/${other.id}.md`, evidence: evidence.id },
			}),
		);
	}
};

const checkVerification = (
	evidence: Evidence,
	params: EvidenceParams,
): void => {
	const command = evidence.verification?.command;
	if (command === undefined) {
		return;
	}
	const detail = { file: `output/${evidence.id}.md`, command };
	const isRepeated = params.evidenceList.some(
		(other) =>
			other !== evidence &&
			other.execution_id === evidence.execution_id &&
			other.verification?.command === command,
	);
	if (isRepeated) {
		params.errorList.push(
			new RecordLinkError("error.evidence.verification.duplicated_command", {
				detail,
			}),
		);
	}
	if (
		params.task !== undefined &&
		!params.task.verification.includes(command)
	) {
		params.errorList.push(
			new RecordLinkError("error.evidence.verification.unknown_command", {
				detail,
			}),
		);
	}
};

const missingRecordErrorListOf = (
	execution: Execution,
	idList: string[],
): KanthordError[] =>
	execution.evidence
		.filter((id) => !idList.includes(id))
		.map(
			(id) =>
				new RecordLinkError("error.execution.evidence.missing_record", {
					detail: { file: `output/${execution.id}.md`, evidence: id },
				}),
		);

const readEvidence = (name: string, params: EvidenceParams): void => {
	const evidence = readRecordFile({
		definition: evidenceDefinition,
		directory: params.directory,
		file: `output/${name}`,
		errorList: params.errorList,
	});
	if (evidence === undefined) {
		return;
	}
	params.evidenceList.push(evidence);
	checkExecutionOf(evidence, params);
	checkVerification(evidence, params);
	checkLink(evidence, params);
};

const readEvidenceList = (params: EvidenceParams): Evidence[] => {
	const nameList = params.nameList.filter((name) =>
		isRecordOf("evidence", name),
	);
	const idList = nameList.map((name) => name.slice(0, -3));
	params.errorList.push(
		...params.executionList.flatMap((execution) =>
			missingRecordErrorListOf(execution, idList),
		),
	);
	for (const name of nameList) {
		readEvidence(name, params);
	}
	return params.evidenceList;
};

const readExecution = (name: string, params: OutputParams): Execution[] => {
	const file = `output/${name}`;
	const execution = readRecordFile({
		definition: executionDefinition,
		directory: params.directory,
		file,
		errorList: params.errorList,
	});
	if (execution === undefined) {
		return [];
	}
	if (params.task !== undefined && execution.task_id !== params.task.id) {
		params.errorList.push(
			new RecordLinkError("error.execution.task_id.mismatch", {
				detail: { file },
			}),
		);
	}
	return [execution];
};

const orderErrorListOf = (
	execution: Execution,
	previous: Execution | undefined,
): KanthordError[] => {
	const file = `output/${execution.id}.md`;
	if (previous === undefined) {
		return [];
	}
	if (previous.ended_at === undefined) {
		return [
			new DirectoryLayoutError("error.directory.execution.running_not_last", {
				detail: { file: `output/${previous.id}.md` },
			}),
		];
	}
	return execution.started_at < previous.ended_at
		? [
				new RecordLinkError("error.execution.started_at.before_previous_end", {
					detail: { file },
				}),
			]
		: [];
};

const readExecutionList = (params: OutputParams): Execution[] => {
	const executionList = params.nameList
		.filter((name) => isRecordOf("execution", name))
		.flatMap((name) => readExecution(name, params));
	const runningList = executionList.filter(
		(execution) => execution.ended_at === undefined,
	);
	if (runningList.length > 1) {
		params.errorList.push(
			new DirectoryLayoutError("error.directory.execution.multiple_running", {
				detail: { file: "output", count: runningList.length },
			}),
		);
	}
	params.errorList.push(
		...executionList.flatMap((execution, position) =>
			orderErrorListOf(execution, executionList[position - 1]),
		),
	);
	return executionList;
};

const fileEntryListOf = (params: LayoutParams): Dirent[] =>
	entryListOf(
		"output/file",
		(path) => readdirSync(path, { recursive: true, withFileTypes: true }),
		params,
	);

const placeOf = (entry: Dirent, directory: string): string =>
	relative(directory, join(entry.parentPath, entry.name)).split(sep).join("/");

const symbolicLinkErrorListOf = (params: FileParams): KanthordError[] =>
	params.entryList
		.filter((entry) => entry.isSymbolicLink())
		.map(
			(entry) =>
				new DirectoryLayoutError("error.directory.file.symbolic_link", {
					detail: { file: placeOf(entry, params.directory) },
				}),
		);

const unlinkedErrorListOf = (params: FileParams): KanthordError[] => {
	const outputDirectory = join(params.directory, "output");
	const linkList = params.evidenceList.map((evidence) => evidence.link);
	const runningList = params.executionList
		.filter((execution) => execution.ended_at === undefined)
		.map((execution) => execution.id);
	return params.entryList
		.filter((entry) => entry.isFile())
		.map((entry) => placeOf(entry, outputDirectory))
		.filter(
			(link) =>
				!linkList.includes(link) &&
				!runningList.includes(link.split("/")[1] ?? ""),
		)
		.map(
			(link) =>
				new DirectoryLayoutError("error.directory.file.unlinked", {
					detail: { file: `output/${link}` },
				}),
		);
};

const afterCompletedErrorListOf = (
	executionOutcomeList: ExecutionOutcome[],
): KanthordError[] => {
	const completedPosition = executionOutcomeList.findIndex(
		(item) => item.outcome === TaskStatus.completed,
	);
	if (completedPosition === -1) {
		return [];
	}
	return executionOutcomeList.slice(completedPosition + 1).map(
		(item) =>
			new DirectoryLayoutError("error.directory.execution.after_completed", {
				detail: { file: `output/${item.executionId}.md` },
			}),
	);
};

const isKnownOutput = (name: string): boolean =>
	name === "file" ||
	isRecordOf("execution", name) ||
	isRecordOf("evidence", name);

const readOutput = (params: OutputParams): DirectoryResult => {
	const unknownNameList = params.nameList.filter(
		(name) => !isKnownOutput(name),
	);
	for (const name of unknownNameList) {
		params.errorList.push(
			new DirectoryLayoutError("error.directory.output.unknown_file", {
				detail: { file: `output/${name}` },
			}),
		);
	}
	const entryList = fileEntryListOf(params);
	const executionList = readExecutionList(params);
	const evidenceList = readEvidenceList({
		directory: params.directory,
		task: params.task,
		nameList: params.nameList,
		executionList,
		evidenceList: [],
		errorList: params.errorList,
	});
	const fileParams = {
		directory: params.directory,
		entryList,
		executionList,
		evidenceList,
	};
	params.errorList.push(
		...symbolicLinkErrorListOf(fileParams),
		...unlinkedErrorListOf(fileParams),
	);
	throwAny(params.errorList, "error.directory.record.invalid");
	const task = params.task;
	if (task === undefined) {
		return { executionOutcomeList: [], outcome: undefined };
	}
	const executionOutcomeList = executionList.map((execution) => ({
		executionId: execution.id,
		outcome: outcomeOf({
			task,
			execution,
			evidenceList: evidenceList.filter(
				(evidence) => evidence.execution_id === execution.id,
			),
		}),
	}));
	throwAny(
		afterCompletedErrorListOf(executionOutcomeList),
		"error.directory.record.invalid",
	);
	return {
		executionOutcomeList,
		outcome: executionOutcomeList.at(-1)?.outcome,
	};
};

export const readDirectory = (directory: string): DirectoryResult => {
	if (!existsSync(join(directory, "input"))) {
		throw new DirectoryLayoutError("error.directory.input.missing", {
			detail: { file: "input" },
		});
	}
	const errorList: KanthordError[] = [];
	const task = readTask(directory, errorList);
	const nameList = nameListOf("output", { directory, errorList }).filter(
		(name) => !name.startsWith("."),
	);
	return readOutput({ directory, task, nameList, errorList });
};
