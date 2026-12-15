import type { Dirent } from "node:fs";
import { readdir } from "node:fs/promises";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { z } from "zod";
import type { KanthordError } from "../error.ts";
import { Text } from "../text.ts";
import {
	childNameListOf,
	entryListOf,
	isDirectory,
	kindOf,
	LayoutParams,
	RecordDirectory,
	readOwnedRecordFile,
	readRecordDirectory,
} from "./directory-layout.ts";
import { DirectoryLayoutError, RecordLinkError } from "./error.ts";
import { type Evidence, evidenceDefinition } from "./evidence.ts";
import { type Execution, executionDefinition } from "./execution.ts";
import {
	fileDirectory,
	fileLinkOf,
	isFileLink,
	placeOf as placeOfLink,
	recordFileOf,
} from "./layout.ts";
import type { Task, TaskRuntime } from "./task.ts";

interface FileEntry {
	place: string;
	entry: Dirent;
}

const isOptionalObject = (value: unknown): boolean =>
	value === undefined || (typeof value === "object" && value !== null);

const TaskParams = LayoutParams.extend({
	directory: RecordDirectory,
	task: z.custom<Task | undefined>(isOptionalObject),
	runtime: z.custom<TaskRuntime | undefined>(isOptionalObject),
	executionList: z.custom<Execution[]>(Array.isArray),
	evidenceList: z.custom<Evidence[]>(Array.isArray),
});
export type TaskParams = z.infer<typeof TaskParams>;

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

export const readExecution = async (
	name: string,
	params: TaskParams,
): Promise<void> => {
	z.parse(Text, name);
	z.parse(TaskParams, params);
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
