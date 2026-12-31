import { createHash, randomUUID } from "node:crypto";
import {
	link,
	mkdir,
	readdir,
	readFile,
	rename,
	rm,
	stat,
	unlink,
	writeFile,
} from "node:fs/promises";
import { dirname, join } from "node:path";
import { setTimeout as pause } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import {
	absent,
	type Collection,
	collectionSchema,
	type DeleteParams,
	type DeleteResult,
	deleteParamsSchema,
	type GetResult,
	notFound,
	type RecordFile,
	recordFileSchema,
	type StateFile,
	type Store,
	stateFileSchema,
	type UpsertParams,
	type UpsertResult,
	upsertParamsSchema,
} from "./store.ts";

type Kind = RecordFile["kind"];

const urlSchema = z.string().startsWith("file://");
const textSchema = z.string();

const nameByFile = { record: "record.md", state: "state.json" } as const;

const lockWaitLimit = 1000;
const lockRetryDelay = 5;

const levelList = ["project", "task", "execution"] as const;
const partCountByKind = {
	repository: 2,
	project: 1,
	task: 2,
	execution: 3,
} as const;
const parentKindByKind = { task: "project", execution: "task" } as const;
const refusedPartList = ["", ".", ".."];

const isKey = (key: string, kind: Kind) => {
	const partList = key.split("/");
	return (
		partList.length === partCountByKind[kind] &&
		!partList.some((part) => refusedPartList.includes(part))
	);
};

const hasKey = (recordFile: RecordFile) =>
	isKey(recordFile.key, recordFile.kind);

const keyedFileSchema = recordFileSchema.refine(hasKey);
const keyedStateSchema = stateFileSchema.refine(hasKey);
const keyedCollectionSchema = collectionSchema.refine(
	(collection) =>
		!("parent" in collection) ||
		isKey(collection.parent, parentKindByKind[collection.kind]),
);

const nameFolder = (kind: Kind, key: string) => {
	const partList = key.split("/");
	if (kind === "repository") return join(kind, ...partList);
	return join(
		...partList.flatMap((part, index) => [levelList[index] ?? "", part]),
	);
};

const allowCode = (error: NodeJS.ErrnoException, code: string) => {
	if (error.code !== code) throw error;
};

const readText = (path: string) =>
	readFile(path, "utf8").catch((error) => {
		allowCode(error, "ENOENT");
		return undefined;
	});

const hashText = (text: string) =>
	createHash("sha256").update(text).digest("hex");

const temporarySuffix = ".tmp";

const listFolder = async (path: string) => {
	const entryList = await readdir(path, { withFileTypes: true }).catch(
		(error) => {
			allowCode(error, "ENOENT");
			return [];
		},
	);
	return entryList
		.filter((entry) => entry.isDirectory())
		.map((entry) => entry.name);
};

const listNestedFolder = async (path: string) => {
	const outerList = await listFolder(path);
	const keyList = await Promise.all(
		outerList.map(async (outer) => {
			const innerList = await listFolder(join(path, outer));
			return innerList.map((inner) => `${outer}/${inner}`);
		}),
	);
	return keyList.flat();
};

const listTaskFolder = async (path: string) => {
	const nameList = await listFolder(path);
	return nameList.filter((name) => !name.endsWith(temporarySuffix));
};

const hasRecord = (folder: string) =>
	stat(join(folder, nameByFile.record)).then(
		() => true,
		(error) => {
			allowCode(error, "ENOENT");
			return false;
		},
	);

const listCandidate = async (root: string, collection: Collection) => {
	if ("parent" in collection) {
		const { kind, parent } = collection;
		const parentFolder = nameFolder(parentKindByKind[kind], parent);
		const listName = kind === "task" ? listTaskFolder : listFolder;
		const nameList = await listName(join(root, parentFolder, kind));
		return nameList.map((name) => `${parent}/${name}`);
	}
	const folder = join(root, collection.kind);
	return collection.kind === "repository"
		? listNestedFolder(folder)
		: listFolder(folder);
};

const nameTemporary = (path: string) =>
	`${path}.${randomUUID()}${temporarySuffix}`;

const writeSynced = (path: string, text: string) =>
	writeFile(path, text, { flag: "wx", flush: true });

const create = async (path: string, text: string): Promise<UpsertResult> => {
	await mkdir(dirname(path), { recursive: true });
	const temporaryPath = nameTemporary(path);
	try {
		await writeSynced(temporaryPath, text);
		return await link(temporaryPath, path).then(
			() => "written" as const,
			(error) => {
				allowCode(error, "EEXIST");
				return "conflict" as const;
			},
		);
	} finally {
		await rm(temporaryPath, { force: true });
	}
};

const tryLock = (lockPath: string) =>
	writeFile(lockPath, "", { flag: "wx" }).then(
		() => true,
		(error) => {
			allowCode(error, "EEXIST");
			return false;
		},
	);

const takeLock = async (lockPath: string) => {
	const deadline = performance.now() + lockWaitLimit;
	while (!(await tryLock(lockPath))) {
		if (performance.now() >= deadline) return false;
		await pause(lockRetryDelay);
	}
	return true;
};

type Replacement = { path: string; temporaryPath: string };

const renameSameVersion = async (
	{ path, temporaryPath }: Replacement,
	ifVersion: string,
): Promise<UpsertResult> => {
	const found = await readText(path);
	if (found === undefined || hashText(found) !== ifVersion) return "conflict";
	await rename(temporaryPath, path);
	return "written";
};

const replaceLocked = async (
	replacement: Replacement,
	ifVersion: string,
): Promise<UpsertResult> => {
	const lockPath = `${replacement.path}.lock`;
	if (!(await takeLock(lockPath))) return "locked";
	try {
		return await renameSameVersion(replacement, ifVersion);
	} finally {
		await rm(lockPath, { force: true });
	}
};

const replace = async (
	path: string,
	text: string,
	params: UpsertParams,
): Promise<UpsertResult> => {
	if ((await readText(path)) === undefined) return "conflict";
	const temporaryPath = nameTemporary(path);
	try {
		await writeSynced(temporaryPath, text);
		return await replaceLocked({ path, temporaryPath }, params.ifVersion);
	} finally {
		await rm(temporaryPath, { force: true });
	}
};

const removeFolder = async (folder: string) => {
	const removedFolder = nameTemporary(folder);
	await rename(folder, removedFolder);
	await rm(removedFolder, { recursive: true, force: true });
};

const removeSameVersion = async (
	path: string,
	ifVersion: string,
): Promise<DeleteResult> => {
	const found = await readText(path);
	if (found === undefined || hashText(found) !== ifVersion) return "conflict";
	await unlink(join(dirname(path), nameByFile.record));
	await removeFolder(dirname(path));
	return "deleted";
};

const removeLocked = async (
	path: string,
	ifVersion: string,
): Promise<DeleteResult> => {
	const lockPath = `${path}.lock`;
	if (!(await takeLock(lockPath))) return "locked";
	try {
		return await removeSameVersion(path, ifVersion);
	} finally {
		await rm(lockPath, { force: true });
	}
};

const giveConflict = (error: NodeJS.ErrnoException) => {
	allowCode(error, "ENOENT");
	return "conflict" as const;
};

export class FileStore implements Store {
	readonly #root: string;

	constructor(url: string) {
		const address = z.parse(urlSchema, url);
		this.#root = fileURLToPath(address);
	}

	async list(collection: Collection): Promise<string[]> {
		const checkedCollection = z.parse(keyedCollectionSchema, collection);
		const candidateList = await listCandidate(this.#root, checkedCollection);
		const keyList = await Promise.all(
			candidateList.map(async (key) => {
				const folder = nameFolder(checkedCollection.kind, key);
				return (await hasRecord(join(this.#root, folder))) ? [key] : [];
			}),
		);
		return keyList.flat().sort();
	}

	async get(recordFile: RecordFile): Promise<GetResult> {
		const checkedFile = z.parse(keyedFileSchema, recordFile);
		const text = await readText(this.locate(checkedFile));
		return text === undefined ? notFound : { text, version: hashText(text) };
	}

	async upsert(
		recordFile: RecordFile,
		text: string,
		params: UpsertParams,
	): Promise<UpsertResult> {
		const checkedFile = z.parse(keyedFileSchema, recordFile);
		const checkedText = z.parse(textSchema, text);
		const checkedParams = z.parse(upsertParamsSchema, params);
		const path = this.locate(checkedFile);
		return checkedParams.ifVersion === absent
			? create(path, checkedText)
			: replace(path, checkedText, checkedParams).catch(giveConflict);
	}

	async delete(
		stateFile: StateFile,
		params: DeleteParams,
	): Promise<DeleteResult> {
		const checkedFile = z.parse(keyedStateSchema, stateFile);
		const checkedParams = z.parse(deleteParamsSchema, params);
		const path = this.locate(checkedFile);
		return removeLocked(path, checkedParams.ifVersion).catch(giveConflict);
	}

	locate(recordFile: RecordFile): string {
		const checkedFile = z.parse(keyedFileSchema, recordFile);
		return join(
			this.#root,
			nameFolder(checkedFile.kind, checkedFile.key),
			nameByFile[checkedFile.file],
		);
	}
}
