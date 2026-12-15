import type { Stats } from "node:fs";
import { lstat, readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { errorListOf, type KanthordError } from "../error.ts";
import { Text } from "../text.ts";
import { DirectoryLayoutError, RecordLinkError } from "./error.ts";
import {
	nameListByTable,
	recordFile,
	recordFileOf,
	type Table,
	tableList,
} from "./layout.ts";
import { RecordDefinition, readRecord } from "./record.ts";

interface Identified {
	id: string;
}

export const LayoutParams = z.object({
	root: z.string(),
	errorList: z.custom<KanthordError[]>(Array.isArray),
});
export type LayoutParams = z.infer<typeof LayoutParams>;

const Place = z.object({ file: z.string(), scope: z.string() });
export type Place = z.infer<typeof Place>;

interface FileRead<Value> extends Place {
	isListed: boolean;
	parse: (text: string) => Value;
}

const FileReadShape = Place.extend({
	isListed: z.boolean(),
	parse: z.custom<(text: string) => unknown>(
		(value) => typeof value === "function",
	),
});

const TableName = z.enum(tableList);

const RecordPlace = z.object({
	table: TableName,
	name: z.string(),
	parent: z.string(),
});
type RecordPlace = z.infer<typeof RecordPlace>;

export const RecordDirectory = RecordPlace.extend({
	path: z.string(),
	nameList: z.array(z.string()),
});
export type RecordDirectory = z.infer<typeof RecordDirectory>;

const OwnedParams = LayoutParams.extend({
	owner: z.object({ column: z.string(), id: z.string() }),
});
type OwnedParams = z.infer<typeof OwnedParams>;

const Reading = z.instanceof(Promise);

interface SystemError {
	code: string;
}

type Kind = "missing" | "directory" | "symbolic_link" | "other" | "unreadable";

interface StatRead {
	stat: Stats | undefined;
	kind: Kind;
	reason: string;
}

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

export const kindOf = async (path: string): Promise<Kind> =>
	(await statOf(z.parse(Text, path))).kind;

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

export const isDirectory = async (
	place: Place,
	params: LayoutParams,
): Promise<boolean> => {
	z.parse(Place, place);
	z.parse(LayoutParams, params);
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

export const entryListOf = async <Entry>(
	place: Place,
	reading: Promise<Entry[]>,
	params: LayoutParams,
): Promise<Entry[] | undefined> => {
	z.parse(Place, place);
	z.parse(Reading, reading);
	z.parse(LayoutParams, params);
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

export const recordNameListOf = async (
	place: Place,
	table: Table,
	params: LayoutParams,
): Promise<string[] | undefined> => {
	z.parse(Place, place);
	z.parse(TableName, table);
	z.parse(LayoutParams, params);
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

export const childNameListOf = async (
	directory: RecordDirectory,
	table: Table,
	params: LayoutParams,
): Promise<string[]> => {
	z.parse(RecordDirectory, directory);
	z.parse(TableName, table);
	z.parse(LayoutParams, params);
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

export const readRecordDirectory = async (
	record: RecordPlace,
	params: LayoutParams,
): Promise<RecordDirectory | undefined> => {
	z.parse(RecordPlace, record);
	z.parse(LayoutParams, params);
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

export const readFileOf = async <Value>(
	fileRead: FileRead<Value>,
	params: LayoutParams,
): Promise<Value | undefined> => {
	z.parse(FileReadShape, fileRead);
	z.parse(LayoutParams, params);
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

export const readRecordFile = async <Row extends Identified>(
	definition: RecordDefinition<Row>,
	directory: RecordDirectory,
	params: LayoutParams,
): Promise<Row | undefined> => {
	z.parse(RecordDefinition, definition);
	z.parse(RecordDirectory, directory);
	z.parse(LayoutParams, params);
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

export const readOwnedRecordFile = async <Row extends Identified>(
	definition: RecordDefinition<Row>,
	directory: RecordDirectory,
	params: OwnedParams,
): Promise<Row | undefined> => {
	z.parse(RecordDefinition, definition);
	z.parse(RecordDirectory, directory);
	z.parse(OwnedParams, params);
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
