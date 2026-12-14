import type { Dirent, Stats } from "node:fs";
import { lstat, readdir, readFile } from "node:fs/promises";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { z } from "zod";
import { errorListOf, type KanthordError, throwAny } from "../error.ts";
import { Limit } from "../parallel.ts";
import { Text } from "../text.ts";
import {
	DirectoryLayoutError,
	RecordLinkError,
	RecordValueError,
} from "./error.ts";
import { type Evidence, evidenceDefinition } from "./evidence.ts";
import { type Execution, executionDefinition } from "./execution.ts";
import { idOf } from "./id.ts";
import {
	fileDirectory,
	fileLinkOf,
	isFileLink,
	nameListByTable,
	placeOf as placeOfLink,
	recordFile,
	recordFileOf,
	runtimeFile,
	runtimeFileOf,
	type Table,
	taskDirectoryOf,
} from "./layout.ts";
import { type Outcome, outcomeOf } from "./outcome.ts";
import { type RecordDefinition, readRecord } from "./record.ts";
import { readRuntime } from "./runtime.ts";
import { isReachable, isReady, lastExecutionOf } from "./status.ts";
import {
	emptyColumnListOf,
	leaseStatusList,
	type Message,
	type Task,
	type TaskRuntime,
	TaskStatus,
	taskDefinition,
} from "./task.ts";

export interface ExecutionOutcome {
	executionId: string;
	execution: Execution;
	outcome: Outcome | undefined;
}

export interface TaskResult {
	taskId: string;
	task: Task;
	status: TaskStatus;
	runtime: TaskRuntime;
	executionOutcomeList: ExecutionOutcome[];
}

export interface DirectoryResult {
	taskResultList: TaskResult[];
	evidenceList: Evidence[];
}

interface Identified {
	id: string;
}

interface LayoutParams {
	root: string;
	errorList: KanthordError[];
}

interface FileEntry {
	place: string;
	entry: Dirent;
}

interface Place {
	file: string;
	scope: string;
}

interface FileRead<Value> extends Place {
	isListed: boolean;
	parse: (text: string) => Value;
}

interface RecordPlace {
	table: Table;
	name: string;
	parent: string;
}

interface RecordDirectory extends RecordPlace {
	path: string;
	nameList: string[];
}

interface Owner {
	column: string;
	id: string;
}

interface OwnedParams extends LayoutParams {
	owner: Owner;
}

interface TaskRead {
	id: string;
	task: Task | undefined;
	runtime: TaskRuntime | undefined;
	executionList: Execution[];
	evidenceList: Evidence[];
	errorList: KanthordError[];
}

interface TaskParams extends LayoutParams {
	directory: RecordDirectory;
	task: Task | undefined;
	runtime: TaskRuntime | undefined;
	executionList: Execution[];
	evidenceList: Evidence[];
}

interface ExecutionParams extends LayoutParams {
	directory: RecordDirectory;
	task: Task | undefined;
	execution: Execution | undefined;
	fileEntryList: FileEntry[];
	filePlaceSet: Set<string>;
	listedIdSet: Set<string>;
	commandSet: Set<string>;
	evidenceList: Evidence[];
}

interface EvidenceRead {
	evidence: Evidence | undefined;
	hasSymbolicLink: boolean;
}

interface LinkCheck {
	link: string;
	hasSymbolicLink: boolean;
}

interface FileParams {
	fileEntryList: FileEntry[];
	execution: Execution | undefined;
	evidenceList: Evidence[];
}

interface SystemError {
	code: string;
}

type Kind = "missing" | "directory" | "symbolic_link" | "other" | "unreadable";

interface StatRead {
	stat: Stats | undefined;
	kind: Kind;
	reason: string;
}

const invalidCode = "error.directory.record.invalid";

const missingReasonList = ["ENOENT", "ENOTDIR"];

const isSystemError = (error: unknown): error is SystemError =>
	error instanceof Error &&
	"syscall" in error &&
	"code" in error &&
	typeof error.code === "string";

const kindOfStat = (stat: Stats): Kind => {
	if (stat.isSymbolicLink()) {
		return "symbolic_link";
	}
	return stat.isDirectory() ? "directory" : "other";
};

const statOf = async (path: string): Promise<StatRead> => {
	try {
		const stat = await lstat(path);
		return { stat, kind: kindOfStat(stat), reason: "" };
	} catch (cause) {
		const reason = isSystemError(cause) ? cause.code : "";
		const kind = missingReasonList.includes(reason) ? "missing" : "unreadable";
		return { stat: undefined, kind, reason };
	}
};

const kindOf = async (path: string): Promise<Kind> => (await statOf(path)).kind;

const reasonByKind: Record<Kind, string | undefined> = {
	missing: undefined,
	directory: undefined,
	symbolic_link: "symbolic_link",
	other: "not_a_directory",
	unreadable: "unreadable",
};

const detailOf = (file: string, read: StatRead): Record<string, string> =>
	read.kind === "unreadable" ? { file, reason: read.reason } : { file };

const unreadableErrorOf = (
	place: Place,
	read: StatRead,
): DirectoryLayoutError =>
	new DirectoryLayoutError(`error.directory.${place.scope}.unreadable`, {
		detail: detailOf(place.file, read),
	});

const isDirectory = async (
	place: Place,
	params: LayoutParams,
): Promise<boolean> => {
	const read = await statOf(join(params.root, place.file));
	const reason = reasonByKind[read.kind];
	if (reason !== undefined) {
		params.errorList.push(
			new DirectoryLayoutError(`error.directory.${place.scope}.${reason}`, {
				detail: detailOf(place.file, read),
			}),
		);
	}
	return read.kind === "directory";
};

const entryListOf = async <Entry>(
	place: Place,
	reading: Promise<Entry[]>,
	params: LayoutParams,
): Promise<Entry[] | undefined> => {
	try {
		return await reading;
	} catch (cause) {
		params.errorList.push(
			new DirectoryLayoutError(`error.directory.${place.scope}.unreadable`, {
				cause,
				detail: {
					file: place.file,
					reason: isSystemError(cause) ? cause.code : "",
				},
			}),
		);
		return undefined;
	}
};

const readRootNameList = async (root: string): Promise<string[]> => {
	try {
		return await readdir(root);
	} catch {
		return [];
	}
};

const readNameList = async (path: string): Promise<string[]> =>
	(await readdir(path)).filter((name) => !name.startsWith(".")).sort();

const nameListOf = async (
	place: Place,
	params: LayoutParams,
): Promise<string[] | undefined> =>
	(await isDirectory(place, params))
		? entryListOf(place, readNameList(join(params.root, place.file)), params)
		: undefined;

const unknownNameErrorListOf = (
	place: Place,
	nameList: string[],
): KanthordError[] =>
	nameList.map(
		(name) =>
			new DirectoryLayoutError(`error.directory.${place.scope}.unknown_name`, {
				detail: { file: `${place.file}/${name}` },
			}),
	);

const recordNameListOf = async (
	place: Place,
	table: Table,
	params: LayoutParams,
): Promise<string[] | undefined> => {
	const nameList = await nameListOf(place, params);
	if (nameList === undefined) {
		return undefined;
	}
	const nameListByIsRecord = Map.groupBy(nameList, (name) =>
		name.startsWith(`${table}_`),
	);
	params.errorList.push(
		...unknownNameErrorListOf(place, nameListByIsRecord.get(false) ?? []),
	);
	return nameListByIsRecord.get(true) ?? [];
};

const childNameListOf = async (
	directory: RecordDirectory,
	table: Table,
	params: LayoutParams,
): Promise<string[]> => {
	if (!directory.nameList.includes(table)) {
		return [];
	}
	const place = { file: `${directory.path}/${table}`, scope: table };
	return (await recordNameListOf(place, table, params)) ?? [];
};

const pathOfRecord = (record: RecordPlace): string =>
	record.parent === ""
		? `${record.table}/${record.name}`
		: `${record.parent}/${record.table}/${record.name}`;

const readRecordDirectory = async (
	record: RecordPlace,
	params: LayoutParams,
): Promise<RecordDirectory | undefined> => {
	const path = pathOfRecord(record);
	const place = { file: path, scope: "record" };
	const nameList = await nameListOf(place, params);
	if (nameList === undefined) {
		return undefined;
	}
	params.errorList.push(
		...unknownNameErrorListOf(
			place,
			nameList.filter((item) => !nameListByTable[record.table].includes(item)),
		),
	);
	return { ...record, path, nameList };
};

const errorListOfRead = (error: unknown, scope: string): KanthordError[] =>
	isSystemError(error)
		? [
				new DirectoryLayoutError(`error.directory.${scope}.unreadable`, {
					detail: { reason: error.code },
				}),
			]
		: errorListOf(error);

const readFileOf = async <Value>(
	fileRead: FileRead<Value>,
	params: LayoutParams,
): Promise<Value | undefined> => {
	const path = join(params.root, fileRead.file);
	const read = fileRead.isListed ? await statOf(path) : undefined;
	if (read?.kind === "unreadable") {
		params.errorList.push(unreadableErrorOf(fileRead, read));
		return undefined;
	}
	const stat = read?.stat;
	if (stat === undefined) {
		params.errorList.push(
			new DirectoryLayoutError(`error.directory.${fileRead.scope}.missing`, {
				detail: { file: fileRead.file },
			}),
		);
		return undefined;
	}
	if (!stat.isFile()) {
		params.errorList.push(
			new DirectoryLayoutError(`error.directory.${fileRead.scope}.not_a_file`, {
				detail: { file: fileRead.file },
			}),
		);
		return undefined;
	}
	try {
		return fileRead.parse(await readFile(path, "utf8"));
	} catch (error) {
		params.errorList.push(
			...errorListOfRead(error, fileRead.scope).map((item) =>
				Object.assign(item, {
					detail: { file: fileRead.file, ...item.detail },
				}),
			),
		);
		return undefined;
	}
};

const readRecordFile = async <Row extends Identified>(
	definition: RecordDefinition<Row>,
	directory: RecordDirectory,
	params: LayoutParams,
): Promise<Row | undefined> => {
	const file = recordFileOf(directory.path);
	const row = await readFileOf(
		{
			file,
			scope: "record",
			isListed: directory.nameList.includes(recordFile),
			parse: (text) => readRecord(definition, text),
		},
		params,
	);
	if (row !== undefined && row.id !== directory.name) {
		params.errorList.push(
			new RecordLinkError(
				`error.${definition.entity}.id.directory_name_mismatch`,
				{ detail: { file } },
			),
		);
		return undefined;
	}
	return row;
};

const readOwnedRecordFile = async <Row extends Identified>(
	definition: RecordDefinition<Row>,
	directory: RecordDirectory,
	params: OwnedParams,
): Promise<Row | undefined> => {
	const owner = params.owner;
	const row = await readRecordFile(definition, directory, params);
	const ownerId =
		row === undefined ? undefined : Reflect.get(row, owner.column);
	if (row !== undefined && ownerId !== owner.id) {
		params.errorList.push(
			new RecordLinkError(
				`error.${definition.entity}.${owner.column}.directory_mismatch`,
				{ detail: { file: recordFileOf(directory.path) } },
			),
		);
		return undefined;
	}
	return row;
};

const emptySectionErrorListOf = (
	task: Task | undefined,
	runtime: TaskRuntime | undefined,
): KanthordError[] => {
	if (
		task === undefined ||
		runtime === undefined ||
		isReady(runtime.status, task)
	) {
		return [];
	}
	return emptyColumnListOf(task).map(
		(column) =>
			new RecordValueError(`error.task.${column}.empty`, {
				detail: { file: recordFileOf(taskDirectoryOf(task.id)), path: column },
			}),
	);
};

const orderErrorListOf = (
	execution: Execution,
	previous: Execution | undefined,
	params: TaskParams,
): KanthordError[] => {
	if (previous === undefined) {
		return [];
	}
	if (previous.ended_at === undefined) {
		return [
			new DirectoryLayoutError("error.directory.execution.running_not_last", {
				detail: { file: executionFileOf(previous, params) },
			}),
		];
	}
	return execution.started_at < previous.ended_at
		? [
				new RecordLinkError("error.execution.started_at.before_previous_end", {
					detail: { file: executionFileOf(execution, params) },
				}),
			]
		: [];
};

const executionFileOf = (execution: Execution, params: TaskParams): string =>
	recordFileOf(`${params.directory.path}/execution/${execution.id}`);

const taskOrderErrorListOf = (params: TaskParams): KanthordError[] => {
	const runningList = params.executionList.filter(
		(execution) => execution.ended_at === undefined,
	);
	const countErrorList =
		runningList.length > 1
			? [
					new DirectoryLayoutError(
						"error.directory.execution.multiple_running",
						{
							detail: {
								file: params.directory.path,
								count: runningList.length,
							},
						},
					),
				]
			: [];
	return [
		...countErrorList,
		...params.executionList.flatMap((execution, position) =>
			orderErrorListOf(execution, params.executionList[position - 1], params),
		),
	];
};

const holderErrorListOf = (
	execution: Execution,
	params: TaskParams,
): KanthordError[] => {
	const runtime = params.runtime;
	const isHeld =
		execution.ended_at !== undefined ||
		runtime === undefined ||
		!leaseStatusList.includes(runtime.status) ||
		runtime.worker_id === execution.worker_id;
	return isHeld
		? []
		: [
				new RecordLinkError("error.execution.worker_id.not_holder", {
					detail: { file: executionFileOf(execution, params) },
				}),
			];
};

const messageErrorOf = (
	code: string,
	message: Message,
	params: TaskParams,
): KanthordError =>
	new RecordLinkError(`error.task.message.${code}`, {
		detail: { file: runtimeFileOf(params.directory.name), message: message.id },
	});

const messageReasonOf = (
	message: Message,
	executionById: Map<string, Execution>,
): string | undefined => {
	const execution = executionById.get(message.execution_id);
	if (execution === undefined) {
		return "execution_unknown";
	}
	if (execution.ended_at !== undefined) {
		return "execution_ended";
	}
	return message.created_at < execution.started_at
		? "before_started_at"
		: undefined;
};

const messageErrorListOf = (params: TaskParams): KanthordError[] => {
	const messageList = params.runtime?.message ?? [];
	const status = params.runtime?.status ?? TaskStatus.pending;
	const executionById = new Map(
		params.executionList.map((execution) => [execution.id, execution]),
	);
	const idSet = new Set<string>();
	const errorList: KanthordError[] = [];
	for (const message of messageList) {
		if (!leaseStatusList.includes(status)) {
			errorList.push(messageErrorOf("unexpected", message, params));
		}
		if (idSet.has(message.id)) {
			errorList.push(messageErrorOf("duplicated_id", message, params));
		}
		idSet.add(message.id);
		const reason = messageReasonOf(message, executionById);
		if (reason !== undefined) {
			errorList.push(messageErrorOf(reason, message, params));
		}
	}
	return errorList;
};

const isInside = (parent: string, child: string): boolean => {
	const path = relative(parent, child);
	return path !== "" && !isAbsolute(path) && path.split(sep)[0] !== "..";
};

const hasSymbolicLink = async (
	root: string,
	target: string,
): Promise<boolean> => {
	const partList = relative(root, target).split(sep);
	const pathList = partList.map((_part, position) =>
		join(root, ...partList.slice(0, position + 1)),
	);
	for (const path of pathList) {
		if ((await kindOf(path)) === "symbolic_link") {
			return true;
		}
	}
	return false;
};

const fileDirectoryPathOf = (directory: RecordDirectory): string =>
	`${directory.path}/${fileDirectory}`;

const isInsideFileDirectory = (
	directory: RecordDirectory,
	link: string,
	params: LayoutParams,
): boolean => {
	const base = resolve(params.root);
	return isInside(
		join(base, fileDirectoryPathOf(directory)),
		resolve(base, placeOfLink(link)),
	);
};

const linkErrorCodeOf = (
	check: LinkCheck,
	params: ExecutionParams,
): string | undefined => {
	const place = placeOfLink(check.link);
	if (!isInsideFileDirectory(params.directory, check.link, params)) {
		return "error.evidence.link.outside_file_directory";
	}
	if (check.hasSymbolicLink) {
		return "error.evidence.link.symbolic_link";
	}
	return params.filePlaceSet.has(place)
		? undefined
		: "error.evidence.link.missing_file";
};

const evidenceFileOf = (evidence: Evidence, params: ExecutionParams): string =>
	recordFileOf(`${params.directory.path}/evidence/${evidence.id}`);

const checkLink = (
	evidence: Evidence,
	read: EvidenceRead,
	params: ExecutionParams,
): void => {
	if (evidence.link === undefined || !isFileLink(evidence.link)) {
		return;
	}
	const code = linkErrorCodeOf(
		{ link: evidence.link, hasSymbolicLink: read.hasSymbolicLink },
		params,
	);
	if (code !== undefined) {
		params.errorList.push(
			new RecordLinkError(code, {
				detail: { file: evidenceFileOf(evidence, params), link: evidence.link },
			}),
		);
	}
};

const unlistedErrorListOf = (
	evidence: Evidence,
	params: ExecutionParams,
): KanthordError[] => {
	const execution = params.execution;
	if (
		execution === undefined ||
		params.listedIdSet.has(evidence.id) ||
		execution.ended_at === undefined
	) {
		return [];
	}
	return [
		new RecordLinkError("error.execution.evidence.unlisted", {
			detail: {
				file: recordFileOf(params.directory.path),
				evidence: evidence.id,
			},
		}),
	];
};

const checkVerification = (
	evidence: Evidence,
	params: ExecutionParams,
): void => {
	const verification = evidence.verification;
	if (verification === undefined) {
		return;
	}
	const command = verification.command;
	const detail = { file: evidenceFileOf(evidence, params), command };
	const key = JSON.stringify([verification.round, command]);
	const isRepeated = params.commandSet.has(key);
	params.commandSet.add(key);
	if (isRepeated) {
		params.errorList.push(
			new RecordLinkError("error.evidence.verification.duplicated_command", {
				detail,
			}),
		);
	}
	const task = params.task;
	if (task !== undefined && !task.verification.includes(command)) {
		params.errorList.push(
			new RecordLinkError("error.evidence.verification.unknown_command", {
				detail,
			}),
		);
	}
};

const linkedSymbolicLinkOf = async (
	evidence: Evidence | undefined,
	params: ExecutionParams,
): Promise<boolean> => {
	const link = evidence?.link;
	const isChecked =
		link !== undefined &&
		isFileLink(link) &&
		isInsideFileDirectory(params.directory, link, params);
	if (!isChecked) {
		return false;
	}
	const base = resolve(params.root);
	return hasSymbolicLink(base, resolve(base, placeOfLink(link)));
};

const readEvidence = async (
	name: string,
	params: ExecutionParams,
): Promise<EvidenceRead> => {
	const directory = await readRecordDirectory(
		{ table: "evidence", name, parent: params.directory.path },
		params,
	);
	if (directory === undefined) {
		return { evidence: undefined, hasSymbolicLink: false };
	}
	const evidence = await readOwnedRecordFile(evidenceDefinition, directory, {
		...params,
		owner: { column: "execution_id", id: params.directory.name },
	});
	return {
		evidence,
		hasSymbolicLink: await linkedSymbolicLinkOf(evidence, params),
	};
};

const checkEvidence = (read: EvidenceRead, params: ExecutionParams): void => {
	const evidence = read.evidence;
	if (evidence === undefined) {
		return;
	}
	params.evidenceList.push(evidence);
	params.errorList.push(...unlistedErrorListOf(evidence, params));
	checkVerification(evidence, params);
	checkLink(evidence, read, params);
};

const missingRecordErrorListOf = (
	nameList: string[],
	params: ExecutionParams,
): KanthordError[] => {
	const nameSet = new Set(nameList);
	return (params.execution?.evidence ?? [])
		.filter((id) => !nameSet.has(id))
		.map(
			(id) =>
				new RecordLinkError("error.execution.evidence.missing_record", {
					detail: { file: recordFileOf(params.directory.path), evidence: id },
				}),
		);
};

const readFileEntryList = (path: string): Promise<Dirent[]> =>
	readdir(path, { recursive: true, withFileTypes: true });

const placeOf = (entry: Dirent, root: string): string =>
	relative(root, join(entry.parentPath, entry.name)).split(sep).join("/");

const fileEntryListOf = async (
	directory: RecordDirectory,
	params: LayoutParams,
): Promise<FileEntry[]> => {
	const place = { file: fileDirectoryPathOf(directory), scope: "file" };
	const isListed = directory.nameList.includes(fileDirectory);
	const entryList =
		isListed && (await isDirectory(place, params))
			? ((await entryListOf(
					place,
					readFileEntryList(join(params.root, place.file)),
					params,
				)) ?? [])
			: [];
	return entryList.map((entry) => ({
		place: placeOf(entry, params.root),
		entry,
	}));
};

const isOtherKind = (entry: Dirent): boolean =>
	!(entry.isFile() || entry.isDirectory() || entry.isSymbolicLink());

const fileErrorOf = (reason: string, fileEntry: FileEntry): KanthordError =>
	new DirectoryLayoutError(`error.directory.file.${reason}`, {
		detail: { file: fileEntry.place },
	});

const fileErrorListOf = (params: FileParams): KanthordError[] => {
	const isRunning =
		params.execution !== undefined && params.execution.ended_at === undefined;
	const linkSet = new Set(params.evidenceList.map((evidence) => evidence.link));
	const unlinkedList = params.fileEntryList.filter(
		(fileEntry) =>
			fileEntry.entry.isFile() &&
			!isRunning &&
			!linkSet.has(fileLinkOf(fileEntry.place)),
	);
	return [
		...params.fileEntryList
			.filter((fileEntry) => fileEntry.entry.isSymbolicLink())
			.map((fileEntry) => fileErrorOf("symbolic_link", fileEntry)),
		...params.fileEntryList
			.filter((fileEntry) => isOtherKind(fileEntry.entry))
			.map((fileEntry) => fileErrorOf("not_a_file", fileEntry)),
		...unlinkedList.map((fileEntry) => fileErrorOf("unlinked", fileEntry)),
	];
};

const readExecution = async (
	name: string,
	params: TaskParams,
): Promise<void> => {
	const directory = await readRecordDirectory(
		{ table: "execution", name, parent: params.directory.path },
		params,
	);
	if (directory === undefined) {
		return;
	}
	const execution = await readOwnedRecordFile(executionDefinition, directory, {
		...params,
		owner: { column: "task_id", id: params.directory.name },
	});
	const fileEntryList = await fileEntryListOf(directory, params);
	const executionParams: ExecutionParams = {
		root: params.root,
		errorList: params.errorList,
		directory,
		task: params.task,
		execution,
		fileEntryList,
		filePlaceSet: new Set(
			fileEntryList
				.filter((fileEntry) => fileEntry.entry.isFile())
				.map((fileEntry) => fileEntry.place),
		),
		listedIdSet: new Set(execution?.evidence),
		commandSet: new Set(),
		evidenceList: [],
	};
	const evidenceNameList = await childNameListOf(directory, "evidence", params);
	params.errorList.push(
		...missingRecordErrorListOf(evidenceNameList, executionParams),
	);
	for (const evidenceName of evidenceNameList) {
		checkEvidence(
			await readEvidence(evidenceName, executionParams),
			executionParams,
		);
	}
	params.errorList.push(...fileErrorListOf(executionParams));
	params.executionList.push(...(execution === undefined ? [] : [execution]));
	params.evidenceList.push(...executionParams.evidenceList);
};

const emptyTaskReadOf = (id: string, errorList: KanthordError[]): TaskRead => ({
	id,
	task: undefined,
	runtime: undefined,
	executionList: [],
	evidenceList: [],
	errorList,
});

const readTask = async (name: string, root: string): Promise<TaskRead> => {
	const errorList: KanthordError[] = [];
	const params = { root, errorList };
	const directory = await readRecordDirectory(
		{ table: "task", name, parent: "" },
		params,
	);
	if (directory === undefined) {
		return emptyTaskReadOf(name, errorList);
	}
	const task = await readRecordFile(taskDefinition, directory, params);
	const runtime = await readFileOf(
		{
			file: runtimeFileOf(name),
			scope: "runtime",
			isListed: directory.nameList.includes(runtimeFile),
			parse: readRuntime,
		},
		params,
	);
	errorList.push(...emptySectionErrorListOf(task, runtime));
	const taskParams: TaskParams = {
		...params,
		directory,
		task,
		runtime,
		executionList: [],
		evidenceList: [],
	};
	for (const executionName of await childNameListOf(
		directory,
		"execution",
		params,
	)) {
		await readExecution(executionName, taskParams);
	}
	errorList.push(
		...taskOrderErrorListOf(taskParams),
		...taskParams.executionList.flatMap((execution) =>
			holderErrorListOf(execution, taskParams),
		),
		...messageErrorListOf(taskParams),
	);
	return {
		id: name,
		task,
		runtime,
		executionList: taskParams.executionList,
		evidenceList: taskParams.evidenceList,
		errorList,
	};
};

const afterCompletedErrorListOf = (taskResult: TaskResult): KanthordError[] => {
	const executionOutcomeList = taskResult.executionOutcomeList;
	const completedPosition = executionOutcomeList.findIndex(
		(item) => item.outcome === TaskStatus.completed,
	);
	if (completedPosition === -1) {
		return [];
	}
	return executionOutcomeList.slice(completedPosition + 1).map(
		(item) =>
			new DirectoryLayoutError("error.directory.execution.after_completed", {
				detail: {
					file: recordFileOf(
						`${taskDirectoryOf(taskResult.taskId)}/execution/${item.executionId}`,
					),
				},
			}),
	);
};

const statusErrorListOf = (taskResult: TaskResult): KanthordError[] => {
	const lastExecution = lastExecutionOf(
		taskResult.executionOutcomeList.map((item) => item.outcome),
	);
	return isReachable(taskResult.status, lastExecution)
		? []
		: [
				new RecordLinkError("error.task.status.unreachable", {
					detail: {
						file: runtimeFileOf(taskResult.taskId),
						status: taskResult.status,
						last_execution: lastExecution,
					},
				}),
			];
};

const taskResultListOf = (taskRead: TaskRead): TaskResult[] => {
	const { task, runtime } = taskRead;
	if (task === undefined || runtime === undefined) {
		return [];
	}
	const evidenceListByExecutionId = Map.groupBy(
		taskRead.evidenceList,
		(evidence) => evidence.execution_id,
	);
	const executionOutcomeList = taskRead.executionList.map((execution) => ({
		executionId: execution.id,
		execution,
		outcome: outcomeOf({
			task,
			execution,
			evidenceList: evidenceListByExecutionId.get(execution.id) ?? [],
		}),
	}));
	return [
		{
			taskId: task.id,
			task,
			status: runtime.status,
			runtime,
			executionOutcomeList,
		},
	];
};

const resultOf = (
	errorList: KanthordError[],
	taskReadList: TaskRead[],
): DirectoryResult => {
	throwAny(
		[...errorList, ...taskReadList.flatMap((taskRead) => taskRead.errorList)],
		invalidCode,
	);
	const taskResultList = taskReadList.flatMap(taskResultListOf);
	throwAny(
		taskResultList.flatMap((taskResult) => {
			const afterCompletedList = afterCompletedErrorListOf(taskResult);
			return afterCompletedList.length > 0
				? afterCompletedList
				: statusErrorListOf(taskResult);
		}),
		invalidCode,
	);
	return {
		taskResultList,
		evidenceList: taskReadList.flatMap((taskRead) => taskRead.evidenceList),
	};
};

const readTaskList = (
	nameList: string[],
	root: string,
): Promise<TaskRead[]> => {
	const limit = new Limit();
	return Promise.all(
		nameList.map(async (name) => {
			using _slot = await limit.take();
			return await readTask(name, root);
		}),
	);
};

const taskPlace: Place = { file: "task", scope: "task" };

const taskNameListOf = async (params: LayoutParams): Promise<string[]> => {
	const rootNameList = await readRootNameList(params.root);
	const nameList = rootNameList.includes("task")
		? await recordNameListOf(taskPlace, "task", params)
		: undefined;
	const isMissing = nameList?.length === 0 || !rootNameList.includes("task");
	if (isMissing) {
		params.errorList.push(
			new DirectoryLayoutError("error.directory.task.missing", {
				detail: { file: "task" },
			}),
		);
	}
	return nameList ?? [];
};

const taskId = idOf("task");

const isTaskId = (name: string): boolean =>
	taskId.safeParse(name).data === name;

export const readDirectory = async (
	directory: string,
): Promise<DirectoryResult> => {
	const root = z.parse(Text, directory);
	const params = { root, errorList: [] };
	const nameList = await taskNameListOf(params);
	return resultOf(params.errorList, await readTaskList(nameList, root));
};

const TaskIdList = z.array(z.string());

export const readDirectoryPart = async (
	directory: string,
	idList: string[],
): Promise<DirectoryResult> => {
	const root = z.parse(Text, directory);
	const taskIdList = z.parse(TaskIdList, idList);
	const params = { root, errorList: [] };
	const nameList = (await isDirectory(taskPlace, params))
		? [...new Set(taskIdList)].filter(isTaskId).sort()
		: [];
	const limit = new Limit();
	const kindList = await Promise.all(
		nameList.map(async (name) => {
			using _slot = await limit.take();
			return await kindOf(join(root, taskDirectoryOf(name)));
		}),
	);
	return resultOf(
		params.errorList,
		await readTaskList(
			nameList.filter((_name, position) => kindList[position] !== "missing"),
			root,
		),
	);
};
