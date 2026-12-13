import type { Dirent, Stats } from "node:fs";
import { lstat, readdir, readFile } from "node:fs/promises";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { errorListOf, type KanthordError, throwAny } from "../error.ts";
import { mapInParallel } from "../parallel.ts";
import {
	DirectoryLayoutError,
	RecordLinkError,
	RecordValueError,
} from "./error.ts";
import { type Evidence, evidenceDefinition } from "./evidence.ts";
import { type Execution, executionDefinition } from "./execution.ts";
import {
	fileDirectory,
	fileDirectoryOf,
	fileLinkOf,
	isFileLink,
	nameListByTable,
	placeOf as placeOfLink,
	recordDirectoryOf,
	recordFile,
	recordFileOf,
	runtimeFile,
	runtimeFileOf,
	type Table,
} from "./layout.ts";
import { type Outcome, outcomeOf } from "./outcome.ts";
import { type RecordDefinition, readRecord } from "./record.ts";
import { readRuntime } from "./runtime.ts";
import { isReachable, isReady, lastExecutionOf } from "./status.ts";
import {
	emptyColumnListOf,
	leaseStatusList,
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

export type DirectoryPart = Record<Table, string[]>;

interface Identified {
	id: string;
}

interface LayoutParams {
	root: string;
	rootNameList: string[];
	errorList: KanthordError[];
}

interface FileEntry {
	executionId: string;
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

interface RecordDirectory {
	table: Table;
	name: string;
	nameList: string[];
}

interface TaskEntry {
	id: string;
	task: Task | undefined;
	runtime: TaskRuntime | undefined;
}

interface NameSource {
	nameListOf(table: Table, params: LayoutParams): Promise<string[] | undefined>;
	checkTaskList(nameList: string[] | undefined, params: LayoutParams): void;
}

interface ExecutionParams extends LayoutParams {
	taskIdList: string[];
}

interface EvidenceParams extends LayoutParams {
	taskList: Task[];
	executionList: Execution[];
	evidenceList: Evidence[];
	fileEntryList: FileEntry[];
}

interface FileParams {
	fileEntryList: FileEntry[];
	executionList: Execution[];
	evidenceList: Evidence[];
}

interface OutcomeParams {
	taskEntryList: TaskEntry[];
	executionList: Execution[];
	evidenceList: Evidence[];
}

interface SystemError {
	code: string;
}

interface Collected<Value> {
	value: Value;
	errorList: KanthordError[];
}

interface EvidenceRead {
	evidence: Evidence | undefined;
	hasSymbolicLink: boolean;
}

interface LinkCheck {
	evidence: Evidence;
	link: string;
	hasSymbolicLink: boolean;
}

type Read<Item, Value, Params extends LayoutParams> = (
	item: Item,
	params: Params,
) => Promise<Value>;

type Kind = "missing" | "directory" | "symbolic_link" | "other";

const invalidCode = "error.directory.record.invalid";

const collectAll = <Item, Value, Params extends LayoutParams>(
	itemList: Item[],
	read: Read<Item, Value, Params>,
	params: Params,
): Promise<Collected<Value>[]> =>
	mapInParallel(itemList, async (item) => {
		const own = { ...params, errorList: [] };
		return { value: await read(item, own), errorList: own.errorList };
	});

const readAll = async <Item, Value, Params extends LayoutParams>(
	itemList: Item[],
	read: Read<Item, Value, Params>,
	params: Params,
): Promise<Value[]> => {
	const collectedList = await collectAll(itemList, read, params);
	for (const collected of collectedList) {
		params.errorList.push(...collected.errorList);
	}
	return collectedList.map((collected) => collected.value);
};

const statOf = async (path: string): Promise<Stats | undefined> => {
	try {
		return await lstat(path);
	} catch {
		return undefined;
	}
};

const kindOf = async (path: string): Promise<Kind> => {
	const stat = await statOf(path);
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

const isSystemError = (error: unknown): error is SystemError =>
	error instanceof Error &&
	"syscall" in error &&
	"code" in error &&
	typeof error.code === "string";

const isDirectory = async (
	place: Place,
	params: LayoutParams,
): Promise<boolean> => {
	const kind = await kindOf(join(params.root, place.file));
	const reason = reasonByKind[kind];
	if (reason !== undefined) {
		params.errorList.push(
			new DirectoryLayoutError(`error.directory.${place.scope}.${reason}`, {
				detail: { file: place.file },
			}),
		);
	}
	return kind === "directory";
};

const readEntryList = async <Entry>(
	place: Place,
	read: (path: string) => Promise<Entry[]>,
	params: LayoutParams,
): Promise<Entry[] | undefined> => {
	try {
		return await read(join(params.root, place.file));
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
		? readEntryList(place, readNameList, params)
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
	table: Table,
	params: LayoutParams,
): Promise<string[] | undefined> => {
	const place = { file: table, scope: table };
	const nameList = params.rootNameList.includes(table)
		? await nameListOf(place, params)
		: undefined;
	if (nameList === undefined) {
		return undefined;
	}
	const recordNameList = nameList.filter((name) =>
		name.startsWith(`${table}_`),
	);
	params.errorList.push(
		...unknownNameErrorListOf(
			place,
			nameList.filter((name) => !recordNameList.includes(name)),
		),
	);
	return recordNameList;
};

const recordDirectoryListOf = async (
	table: Table,
	name: string,
	params: LayoutParams,
): Promise<RecordDirectory[]> => {
	const place = { file: recordDirectoryOf(table, name), scope: "record" };
	const nameList = await nameListOf(place, params);
	if (nameList === undefined) {
		return [];
	}
	params.errorList.push(
		...unknownNameErrorListOf(
			place,
			nameList.filter((item) => !nameListByTable[table].includes(item)),
		),
	);
	return [{ table, name, nameList }];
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
	const stat = fileRead.isListed ? await statOf(path) : undefined;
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
	const file = recordFileOf(directory.table, directory.name);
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

const readTaskEntry = async (
	id: string,
	params: LayoutParams,
): Promise<TaskEntry> => {
	const directory = (await recordDirectoryListOf("task", id, params))[0];
	if (directory === undefined) {
		return { id, task: undefined, runtime: undefined };
	}
	return {
		id,
		task: await readRecordFile(taskDefinition, directory, params),
		runtime: await readFileOf(
			{
				file: runtimeFileOf(id),
				scope: "runtime",
				isListed: directory.nameList.includes(runtimeFile),
				parse: readRuntime,
			},
			params,
		),
	};
};

const emptySectionErrorListOf = (taskEntry: TaskEntry): KanthordError[] => {
	const { task, runtime } = taskEntry;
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
				detail: { file: recordFileOf("task", task.id), path: column },
			}),
	);
};

const readExecution = async (
	directory: RecordDirectory,
	params: ExecutionParams,
): Promise<Execution[]> => {
	const execution = await readRecordFile(
		executionDefinition,
		directory,
		params,
	);
	if (execution === undefined) {
		return [];
	}
	if (!params.taskIdList.includes(execution.task_id)) {
		params.errorList.push(
			new RecordLinkError("error.execution.task_id.unknown", {
				detail: { file: recordFileOf("execution", execution.id) },
			}),
		);
	}
	return [execution];
};

const orderErrorListOf = (
	execution: Execution,
	previous: Execution | undefined,
): KanthordError[] => {
	if (previous === undefined) {
		return [];
	}
	if (previous.ended_at === undefined) {
		return [
			new DirectoryLayoutError("error.directory.execution.running_not_last", {
				detail: { file: recordFileOf("execution", previous.id) },
			}),
		];
	}
	return execution.started_at < previous.ended_at
		? [
				new RecordLinkError("error.execution.started_at.before_previous_end", {
					detail: { file: recordFileOf("execution", execution.id) },
				}),
			]
		: [];
};

const executionListOf = (
	taskId: string,
	executionList: Execution[],
): Execution[] =>
	executionList.filter((execution) => execution.task_id === taskId);

const taskOrderErrorListOf = (
	taskId: string,
	executionList: Execution[],
): KanthordError[] => {
	const ownList = executionListOf(taskId, executionList);
	const runningList = ownList.filter(
		(execution) => execution.ended_at === undefined,
	);
	const countErrorList =
		runningList.length > 1
			? [
					new DirectoryLayoutError(
						"error.directory.execution.multiple_running",
						{
							detail: {
								file: recordDirectoryOf("task", taskId),
								count: runningList.length,
							},
						},
					),
				]
			: [];
	return [
		...countErrorList,
		...ownList.flatMap((execution, position) =>
			orderErrorListOf(execution, ownList[position - 1]),
		),
	];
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

const isInsideFileDirectory = (
	evidence: Evidence,
	link: string,
	params: LayoutParams,
): boolean => {
	const base = resolve(params.root);
	return isInside(
		join(base, fileDirectoryOf(evidence.execution_id)),
		resolve(base, placeOfLink(link)),
	);
};

const linkErrorCodeOf = (
	check: LinkCheck,
	params: EvidenceParams,
): string | undefined => {
	const place = placeOfLink(check.link);
	if (!isInsideFileDirectory(check.evidence, check.link, params)) {
		return "error.evidence.link.outside_file_directory";
	}
	if (check.hasSymbolicLink) {
		return "error.evidence.link.symbolic_link";
	}
	const isFile = params.fileEntryList.some(
		(fileEntry) => fileEntry.place === place && fileEntry.entry.isFile(),
	);
	return isFile ? undefined : "error.evidence.link.missing_file";
};

const checkLink = (
	evidence: Evidence,
	read: EvidenceRead,
	params: EvidenceParams,
): void => {
	if (evidence.link === undefined || !isFileLink(evidence.link)) {
		return;
	}
	const code = linkErrorCodeOf(
		{ evidence, link: evidence.link, hasSymbolicLink: read.hasSymbolicLink },
		params,
	);
	if (code !== undefined) {
		params.errorList.push(
			new RecordLinkError(code, {
				detail: {
					file: recordFileOf("evidence", evidence.id),
					link: evidence.link,
				},
			}),
		);
	}
};

const ownerErrorListOf = (
	evidence: Evidence,
	execution: Execution | undefined,
): KanthordError[] => {
	if (execution === undefined) {
		return [
			new RecordLinkError("error.evidence.execution_id.unknown", {
				detail: { file: recordFileOf("evidence", evidence.id) },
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
			detail: {
				file: recordFileOf("execution", execution.id),
				evidence: evidence.id,
			},
		}),
	];
};

const checkExecutionOf = (
	evidence: Evidence,
	execution: Execution | undefined,
	params: EvidenceParams,
): void => {
	const otherList = params.executionList.filter(
		(other) => other !== execution && other.evidence.includes(evidence.id),
	);
	params.errorList.push(
		...ownerErrorListOf(evidence, execution),
		...otherList.map(
			(other) =>
				new RecordLinkError("error.execution.evidence.belongs_to_other", {
					detail: {
						file: recordFileOf("execution", other.id),
						evidence: evidence.id,
					},
				}),
		),
	);
};

const checkVerification = (
	evidence: Evidence,
	task: Task | undefined,
	params: EvidenceParams,
): void => {
	const command = evidence.verification?.command;
	if (command === undefined) {
		return;
	}
	const detail = { file: recordFileOf("evidence", evidence.id), command };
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
	params: LayoutParams,
): Promise<boolean> => {
	const link = evidence?.link;
	const isChecked =
		evidence !== undefined &&
		link !== undefined &&
		isFileLink(link) &&
		isInsideFileDirectory(evidence, link, params);
	if (!isChecked) {
		return false;
	}
	const base = resolve(params.root);
	return hasSymbolicLink(base, resolve(base, placeOfLink(link)));
};

const readEvidenceFile = async (
	directory: RecordDirectory,
	params: LayoutParams,
): Promise<EvidenceRead> => {
	const evidence = await readRecordFile(evidenceDefinition, directory, params);
	return {
		evidence,
		hasSymbolicLink: await linkedSymbolicLinkOf(evidence, params),
	};
};

const checkEvidence = (read: EvidenceRead, params: EvidenceParams): void => {
	const evidence = read.evidence;
	if (evidence === undefined) {
		return;
	}
	const execution = params.executionList.find(
		(candidate) => candidate.id === evidence.execution_id,
	);
	const task = params.taskList.find(
		(candidate) => candidate.id === execution?.task_id,
	);
	params.evidenceList.push(evidence);
	checkExecutionOf(evidence, execution, params);
	checkVerification(evidence, task, params);
	checkLink(evidence, read, params);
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
					detail: {
						file: recordFileOf("execution", execution.id),
						evidence: id,
					},
				}),
		);

const readFileEntryList = (path: string): Promise<Dirent[]> =>
	readdir(path, { recursive: true, withFileTypes: true });

const placeOf = (entry: Dirent, root: string): string =>
	relative(root, join(entry.parentPath, entry.name)).split(sep).join("/");

const fileEntryListOf = async (
	directory: RecordDirectory,
	params: LayoutParams,
): Promise<FileEntry[]> => {
	const place = { file: fileDirectoryOf(directory.name), scope: "file" };
	const isListed = directory.nameList.includes(fileDirectory);
	const entryList =
		isListed && (await isDirectory(place, params))
			? ((await readEntryList(place, readFileEntryList, params)) ?? [])
			: [];
	return entryList.map((entry) => ({
		executionId: directory.name,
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
	const runningList = params.executionList
		.filter((execution) => execution.ended_at === undefined)
		.map((execution) => execution.id);
	const linkList = params.evidenceList.map((evidence) => evidence.link);
	const unlinkedList = params.fileEntryList.filter(
		(fileEntry) =>
			fileEntry.entry.isFile() &&
			!runningList.includes(fileEntry.executionId) &&
			!linkList.includes(fileLinkOf(fileEntry.place)),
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
				detail: { file: recordFileOf("execution", item.executionId) },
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

const taskResultListOf = (
	taskEntry: TaskEntry,
	params: OutcomeParams,
): TaskResult[] => {
	const { task, runtime } = taskEntry;
	if (task === undefined || runtime === undefined) {
		return [];
	}
	const executionOutcomeList = executionListOf(
		task.id,
		params.executionList,
	).map((execution) => ({
		executionId: execution.id,
		execution,
		outcome: outcomeOf({
			task,
			execution,
			evidenceList: params.evidenceList.filter(
				(evidence) => evidence.execution_id === execution.id,
			),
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

const holderErrorListOf = (
	execution: Execution,
	taskEntryList: TaskEntry[],
): KanthordError[] => {
	const runtime = taskEntryList.find(
		(taskEntry) => taskEntry.id === execution.task_id,
	)?.runtime;
	const isHeld =
		execution.ended_at !== undefined ||
		runtime === undefined ||
		!leaseStatusList.includes(runtime.status) ||
		runtime.worker_id === execution.worker_id;
	return isHeld
		? []
		: [
				new RecordLinkError("error.execution.worker_id.not_holder", {
					detail: { file: recordFileOf("execution", execution.id) },
				}),
			];
};

class WholeSource implements NameSource {
	nameListOf(
		table: Table,
		params: LayoutParams,
	): Promise<string[] | undefined> {
		return recordNameListOf(table, params);
	}

	checkTaskList(nameList: string[] | undefined, params: LayoutParams): void {
		const isMissing =
			nameList?.length === 0 || !params.rootNameList.includes("task");
		if (isMissing) {
			params.errorList.push(
				new DirectoryLayoutError("error.directory.task.missing", {
					detail: { file: "task" },
				}),
			);
		}
	}
}

class PartSource implements NameSource {
	readonly #part: DirectoryPart;

	constructor(part: DirectoryPart) {
		this.#part = part;
	}

	async nameListOf(table: Table, params: LayoutParams): Promise<string[]> {
		const nameList = [...new Set(this.#part[table])].sort();
		const kindList = await mapInParallel(nameList, (name) =>
			kindOf(join(params.root, recordDirectoryOf(table, name))),
		);
		return nameList.filter(
			(name, position) =>
				name.startsWith(`${table}_`) && kindList[position] !== "missing",
		);
	}

	checkTaskList(): void {}
}

const readTaskEntryList = async (
	source: NameSource,
	params: LayoutParams,
): Promise<TaskEntry[]> => {
	const nameList = await source.nameListOf("task", params);
	source.checkTaskList(nameList, params);
	const taskEntryList = await readAll(nameList ?? [], readTaskEntry, params);
	params.errorList.push(...taskEntryList.flatMap(emptySectionErrorListOf));
	return taskEntryList;
};

const readRecordDirectoryList = async (
	source: NameSource,
	table: Table,
	params: LayoutParams,
): Promise<RecordDirectory[]> =>
	(
		await readAll(
			(await source.nameListOf(table, params)) ?? [],
			(name: string, own: LayoutParams) =>
				recordDirectoryListOf(table, name, own),
			params,
		)
	).flat();

const readWith = async (
	root: string,
	source: NameSource,
): Promise<DirectoryResult> => {
	const errorList: KanthordError[] = [];
	const params = {
		root,
		rootNameList: await readRootNameList(root),
		errorList,
	};
	const taskEntryList = await readTaskEntryList(source, params);
	const taskIdList = taskEntryList.map((taskEntry) => taskEntry.id);
	const executionDirectoryList = await readRecordDirectoryList(
		source,
		"execution",
		params,
	);
	const executionList = (
		await readAll(executionDirectoryList, readExecution, {
			...params,
			taskIdList,
		})
	).flat();
	const fileEntryList = (
		await readAll(executionDirectoryList, fileEntryListOf, params)
	).flat();
	const evidenceIdList = (await source.nameListOf("evidence", params)) ?? [];
	const evidenceList: Evidence[] = [];
	const evidenceParams = {
		...params,
		taskList: taskEntryList.flatMap((taskEntry) => taskEntry.task ?? []),
		executionList,
		evidenceList,
		fileEntryList,
	};
	errorList.push(
		...taskIdList.flatMap((taskId) =>
			taskOrderErrorListOf(taskId, executionList),
		),
		...executionList.flatMap((execution) =>
			missingRecordErrorListOf(execution, evidenceIdList),
		),
		...executionList.flatMap((execution) =>
			holderErrorListOf(execution, taskEntryList),
		),
	);
	const evidenceDirectoryList = (
		await readAll(
			evidenceIdList,
			(name: string, own: LayoutParams) =>
				recordDirectoryListOf("evidence", name, own),
			params,
		)
	).flat();
	const evidenceReadList = await collectAll(
		evidenceDirectoryList,
		readEvidenceFile,
		params,
	);
	for (const evidenceRead of evidenceReadList) {
		errorList.push(...evidenceRead.errorList);
		checkEvidence(evidenceRead.value, evidenceParams);
	}
	const outcomeParams = { taskEntryList, executionList, evidenceList };
	errorList.push(
		...fileErrorListOf({ fileEntryList, executionList, evidenceList }),
	);
	throwAny(errorList, invalidCode);
	const taskResultList = taskEntryList.flatMap((taskEntry) =>
		taskResultListOf(taskEntry, outcomeParams),
	);
	throwAny(
		taskResultList.flatMap((taskResult) => [
			...afterCompletedErrorListOf(taskResult.executionOutcomeList),
			...statusErrorListOf(taskResult),
		]),
		invalidCode,
	);
	return { taskResultList, evidenceList };
};

export const readDirectory = (root: string): Promise<DirectoryResult> =>
	readWith(root, new WholeSource());

export const readDirectoryPart = (
	root: string,
	part: DirectoryPart,
): Promise<DirectoryResult> => readWith(root, new PartSource(part));
