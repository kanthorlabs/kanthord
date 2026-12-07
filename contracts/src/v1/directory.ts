import { existsSync, lstatSync, readdirSync, readFileSync } from "node:fs";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { errorListOf, type KanthordError, throwAny } from "../error.ts";
import { DirectoryLayoutError, RecordLinkError } from "./error.ts";
import { type Evidence, evidenceDefinition } from "./evidence.ts";
import { type Execution, executionDefinition } from "./execution.ts";
import { type Outcome, outcomeOf } from "./outcome.ts";
import { type RecordDefinition, readRecord } from "./record.ts";
import { type Task, taskDefinition } from "./task.ts";
import { webUrlPattern } from "./url.ts";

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
	try {
		const row = readRecord(params.definition, readFileSync(path, "utf8"));
		if (row.id === name) {
			return row;
		}
		params.errorList.push(
			new RecordLinkError(`${scope}.id.file_name_mismatch`, {
				detail: { file: params.file },
			}),
		);
	} catch (error) {
		for (const item of errorListOf(error)) {
			params.errorList.push(
				Object.assign(item, { detail: { file: params.file, ...item.detail } }),
			);
		}
	}
	return undefined;
};

const readTask = (
	directory: string,
	errorList: KanthordError[],
): Task | undefined => {
	const nameList = nameListOf(join(directory, "input"));
	const taskNameList = nameList.filter((name) => isRecordOf("task", name));
	for (const name of nameList) {
		if (!taskNameList.includes(name)) {
			errorList.push(
				new DirectoryLayoutError("error.directory.input.unknown_file", {
					detail: { file: `input/${name}` },
				}),
			);
		}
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

const hasSymbolicLink = (base: string, target: string): boolean => {
	let path = base;
	for (const part of [
		"file",
		...relative(join(base, "file"), target).split(sep),
	]) {
		path = join(path, part);
		if (lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink()) {
			return true;
		}
	}
	return false;
};

const checkLink = (evidence: Evidence, params: EvidenceParams): void => {
	if (evidence.link === undefined || webUrlPattern.test(evidence.link)) {
		return;
	}
	const detail = { file: `output/${evidence.id}.md`, link: evidence.link };
	const outputDirectory = resolve(params.directory, "output");
	const target = resolve(outputDirectory, evidence.link);
	if (!isInside(join(outputDirectory, "file"), target)) {
		params.errorList.push(
			new RecordLinkError("error.evidence.link.outside_file_directory", {
				detail,
			}),
		);
	} else if (hasSymbolicLink(outputDirectory, target)) {
		params.errorList.push(
			new RecordLinkError("error.evidence.link.symbolic_link", { detail }),
		);
	} else if (!existsSync(target) || !lstatSync(target).isFile()) {
		params.errorList.push(
			new RecordLinkError("error.evidence.link.missing_file", { detail }),
		);
	}
};

const checkExecutionOf = (evidence: Evidence, params: EvidenceParams): void => {
	const execution = params.executionList.find(
		(candidate) => candidate.id === evidence.execution_id,
	);
	if (execution === undefined) {
		params.errorList.push(
			new RecordLinkError("error.evidence.execution_id.unknown", {
				detail: { file: `output/${evidence.id}.md` },
			}),
		);
	} else if (!execution.evidence.includes(evidence.id)) {
		params.errorList.push(
			new RecordLinkError("error.execution.evidence.unlisted", {
				detail: { file: `output/${execution.id}.md`, evidence: evidence.id },
			}),
		);
	}
	for (const other of params.executionList) {
		if (other !== execution && other.evidence.includes(evidence.id)) {
			params.errorList.push(
				new RecordLinkError("error.execution.evidence.belongs_to_other", {
					detail: { file: `output/${other.id}.md`, evidence: evidence.id },
				}),
			);
		}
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

const readEvidenceList = (params: EvidenceParams): Evidence[] => {
	const nameList = nameListOf(join(params.directory, "output")).filter((name) =>
		isRecordOf("evidence", name),
	);
	const idList = nameList.map((name) => name.slice(0, -3));
	for (const execution of params.executionList) {
		for (const id of execution.evidence) {
			if (!idList.includes(id)) {
				params.errorList.push(
					new RecordLinkError("error.execution.evidence.missing_record", {
						detail: { file: `output/${execution.id}.md`, evidence: id },
					}),
				);
			}
		}
	}
	for (const name of nameList) {
		const evidence = readRecordFile({
			definition: evidenceDefinition,
			directory: params.directory,
			file: `output/${name}`,
			errorList: params.errorList,
		});
		if (evidence !== undefined) {
			params.evidenceList.push(evidence);
			checkExecutionOf(evidence, params);
			checkVerification(evidence, params);
			checkLink(evidence, params);
		}
	}
	return params.evidenceList;
};

const readExecutionList = (params: OutputParams): Execution[] => {
	const executionList: Execution[] = [];
	for (const name of nameListOf(join(params.directory, "output"))) {
		if (!isRecordOf("execution", name)) {
			continue;
		}
		const file = `output/${name}`;
		const execution = readRecordFile({
			definition: executionDefinition,
			directory: params.directory,
			file,
			errorList: params.errorList,
		});
		if (execution === undefined) {
			continue;
		}
		executionList.push(execution);
		if (params.task !== undefined && execution.task_id !== params.task.id) {
			params.errorList.push(
				new RecordLinkError("error.execution.task_id.mismatch", {
					detail: { file },
				}),
			);
		}
	}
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

const readOutput = (params: OutputParams): DirectoryResult => {
	for (const name of nameListOf(join(params.directory, "output"))) {
		const isKnown =
			name === "file" ||
			isRecordOf("execution", name) ||
			isRecordOf("evidence", name);
		if (!isKnown) {
			params.errorList.push(
				new DirectoryLayoutError("error.directory.output.unknown_file", {
					detail: { file: `output/${name}` },
				}),
			);
		}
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
