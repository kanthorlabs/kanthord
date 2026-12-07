import { existsSync, lstatSync, readdirSync, readFileSync } from "node:fs";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { errorListOf, type KanthordError, throwAny } from "../error.ts";
import { DirectoryLayoutError, RecordLinkError } from "./error.ts";
import { type Evidence, evidenceDefinition } from "./evidence.ts";
import { type Execution, executionDefinition } from "./execution.ts";
import { type Outcome, outcomeOf } from "./outcome.ts";
import { type RecordDefinition, readRecord } from "./record.ts";
import { type Task, taskDefinition } from "./task.ts";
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

interface OutputParams {
	directory: string;
	task: Task | undefined;
	errorList: KanthordError[];
}

interface EvidenceParams {
	directory: string;
	task: Task | undefined;
	executionList: Execution[];
	evidenceList: Evidence[];
	errorList: KanthordError[];
}

const nameListOf = (directory: string): string[] =>
	existsSync(directory) ? readdirSync(directory).sort() : [];

const isRecordOf = (entity: string, name: string): boolean =>
	name.startsWith(`${entity}_`) && name.endsWith(".md");

const readRow = <Row extends Identified>(
	params: RecordFileParams<Row>,
): Row | undefined => {
	const path = join(params.directory, params.file);
	try {
		return readRecord(params.definition, readFileSync(path, "utf8"));
	} catch (error) {
		params.errorList.push(
			...errorListOf(error).map((item) =>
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
	const nameList = nameListOf(join(directory, "input"));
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
	lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink() === true;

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
	if (execution.evidence.includes(evidence.id)) {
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
	const nameList = nameListOf(join(params.directory, "output")).filter((name) =>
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

const readExecutionList = (params: OutputParams): Execution[] => {
	const executionList = nameListOf(join(params.directory, "output"))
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
	return executionList;
};

const isKnownOutput = (name: string): boolean =>
	name === "file" ||
	isRecordOf("execution", name) ||
	isRecordOf("evidence", name);

const readOutput = (params: OutputParams): DirectoryResult => {
	const unknownNameList = nameListOf(join(params.directory, "output")).filter(
		(name) => !isKnownOutput(name),
	);
	for (const name of unknownNameList) {
		params.errorList.push(
			new DirectoryLayoutError("error.directory.output.unknown_file", {
				detail: { file: `output/${name}` },
			}),
		);
	}
	const executionList = readExecutionList(params);
	const evidenceList = readEvidenceList({
		directory: params.directory,
		task: params.task,
		executionList,
		evidenceList: [],
		errorList: params.errorList,
	});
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
	return readOutput({ directory, task, errorList });
};
