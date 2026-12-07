import { existsSync, lstatSync, readdirSync, readFileSync } from "node:fs";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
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
	faultList: string[];
	executionOutcomeList: ExecutionOutcome[];
	outcome: Outcome | undefined;
}

interface Identified {
	id: string;
}

interface RecordFileParams<Row> {
	definition: RecordDefinition<Row>;
	directory: string;
	path: string;
	faultList: string[];
}

interface OutputParams {
	directory: string;
	task: Task | undefined;
	faultList: string[];
}

interface EvidenceParams {
	directory: string;
	task: Task | undefined;
	executionList: Execution[];
	faultList: string[];
}

interface Output {
	executionOutcomeList: ExecutionOutcome[];
	outcome: Outcome | undefined;
}

const nameListOf = (directory: string): string[] =>
	existsSync(directory) ? readdirSync(directory).sort() : [];

const isRecordOf = (entity: string, name: string): boolean =>
	name.startsWith(`${entity}_`) && name.endsWith(".md");

const readRecordFile = <Row extends Identified>(
	params: RecordFileParams<Row>,
): Row | undefined => {
	const file = join(params.directory, params.path);
	if (!lstatSync(file).isFile()) {
		params.faultList.push(`${params.path}: The path is not a regular file.`);
		return undefined;
	}
	const result = readRecord(params.definition, readFileSync(file, "utf8"));
	for (const fault of result.faultList) {
		params.faultList.push(`${params.path}: ${fault}`);
	}
	const name = params.path.slice(params.path.lastIndexOf("/") + 1, -3);
	if (result.row !== undefined && result.row.id !== name) {
		params.faultList.push(
			`${params.path}: id: The id is not the name of the file.`,
		);
		return undefined;
	}
	return result.row;
};

const readTask = (directory: string, faultList: string[]): Task | undefined => {
	const nameList = nameListOf(join(directory, "input"));
	const taskNameList = nameList.filter((name) => isRecordOf("task", name));
	for (const name of nameList) {
		if (!taskNameList.includes(name)) {
			faultList.push(`input/${name}: The file is not a task record.`);
		}
	}
	if (taskNameList.length !== 1) {
		faultList.push(
			`input: The directory holds ${taskNameList.length} task records. It holds exactly one.`,
		);
		return undefined;
	}
	return readRecordFile({
		definition: taskDefinition,
		directory,
		path: `input/${taskNameList[0]}`,
		faultList,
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
	const outputDirectory = resolve(params.directory, "output");
	const target = resolve(outputDirectory, evidence.link);
	const where = `output/${evidence.id}.md: link:`;
	if (!isInside(join(outputDirectory, "file"), target)) {
		params.faultList.push(
			`${where} The link is not a URL and not a path under file/.`,
		);
	} else if (hasSymbolicLink(outputDirectory, target)) {
		params.faultList.push(
			`${where} The path ${evidence.link} goes through a symbolic link.`,
		);
	} else if (!existsSync(target) || !lstatSync(target).isFile()) {
		params.faultList.push(`${where} The file ${evidence.link} does not exist.`);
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
				params.faultList.push(
					`output/${execution.id}.md: evidence: The evidence ${id} has no record.`,
				);
			}
		}
	}
	const evidenceList: Evidence[] = [];
	for (const name of nameList) {
		const path = `output/${name}`;
		const evidence = readRecordFile({
			definition: evidenceDefinition,
			directory: params.directory,
			path,
			faultList: params.faultList,
		});
		if (evidence === undefined) {
			continue;
		}
		evidenceList.push(evidence);
		const execution = params.executionList.find(
			(candidate) => candidate.id === evidence.execution_id,
		);
		if (execution === undefined) {
			params.faultList.push(
				`${path}: execution_id: The id is not the id of an execution of the directory.`,
			);
		} else if (!execution.evidence.includes(evidence.id)) {
			params.faultList.push(
				`${path}: The execution ${execution.id} does not list this evidence.`,
			);
		}
		for (const other of params.executionList) {
			if (other !== execution && other.evidence.includes(evidence.id)) {
				params.faultList.push(
					`output/${other.id}.md: evidence: The evidence ${evidence.id} belongs to another execution.`,
				);
			}
		}
		const command = evidence.verification?.command;
		const isRepeated = evidenceList.some(
			(other) =>
				other !== evidence &&
				other.execution_id === evidence.execution_id &&
				command !== undefined &&
				other.verification?.command === command,
		);
		if (isRepeated) {
			params.faultList.push(
				`${path}: verification.command: The execution already holds a verification of this command.`,
			);
		}
		if (
			command !== undefined &&
			params.task !== undefined &&
			!params.task.verification.includes(command)
		) {
			params.faultList.push(
				`${path}: verification.command: The task does not hold this command.`,
			);
		}
		checkLink(evidence, params);
	}
	return evidenceList;
};

const readExecutionList = (params: OutputParams): Execution[] => {
	const executionList: Execution[] = [];
	for (const name of nameListOf(join(params.directory, "output"))) {
		if (!isRecordOf("execution", name)) {
			continue;
		}
		const execution = readRecordFile({
			definition: executionDefinition,
			directory: params.directory,
			path: `output/${name}`,
			faultList: params.faultList,
		});
		if (execution === undefined) {
			continue;
		}
		executionList.push(execution);
		if (params.task !== undefined && execution.task_id !== params.task.id) {
			params.faultList.push(
				`output/${name}: task_id: The id is not the id of the task.`,
			);
		}
	}
	const runningList = executionList.filter(
		(execution) => execution.ended_at === undefined,
	);
	if (runningList.length > 1) {
		params.faultList.push(
			`output: ${runningList.length} executions have no ended_at. At most one execution runs at a time.`,
		);
	}
	return executionList;
};

const readOutput = (params: OutputParams): Output => {
	for (const name of nameListOf(join(params.directory, "output"))) {
		const isKnown =
			name === "file" ||
			isRecordOf("execution", name) ||
			isRecordOf("evidence", name);
		if (!isKnown) {
			params.faultList.push(
				`output/${name}: The file is not an execution record and not an evidence record.`,
			);
		}
	}
	const executionList = readExecutionList(params);
	const evidenceList = readEvidenceList({
		directory: params.directory,
		task: params.task,
		executionList,
		faultList: params.faultList,
	});
	const task = params.task;
	if (params.faultList.length > 0 || task === undefined) {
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
	const faultList: string[] = [];
	if (!existsSync(join(directory, "input"))) {
		return {
			faultList: ["input: The directory is missing."],
			executionOutcomeList: [],
			outcome: undefined,
		};
	}
	const task = readTask(directory, faultList);
	const output = readOutput({ directory, task, faultList });
	return { faultList, ...output };
};
