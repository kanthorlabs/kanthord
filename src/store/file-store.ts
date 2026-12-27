import { createHash, randomUUID } from "node:crypto";
import {
	link,
	mkdir,
	readdir,
	readFile,
	rename,
	rm,
	stat,
	writeFile,
} from "node:fs/promises";
import { dirname, join } from "node:path";
import { setTimeout as pause } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import {
	absent,
	type GetResult,
	type Kind,
	kindSchema,
	notFound,
	type RecordFile,
	recordFileSchema,
	type Store,
	type UpsertParams,
	type UpsertResult,
	upsertParamsSchema,
} from "./store.ts";

const urlSchema = z.string().startsWith("file://");
const textSchema = z.string();

const nameByFile = { record: "record.md", state: "state.json" } as const;

const lockWaitLimit = 1000;
const lockRetryDelay = 5;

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

const hasRecord = (folder: string) =>
	stat(join(folder, nameByFile.record)).then(
		() => true,
		(error) => {
			allowCode(error, "ENOENT");
			return false;
		},
	);

const nameTemporary = (path: string) => `${path}.${randomUUID()}.tmp`;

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

export class FileStore implements Store {
	readonly #root: string;

	constructor(url: string) {
		const address = z.parse(urlSchema, url);
		this.#root = fileURLToPath(address);
	}

	async list(kind: Kind): Promise<string[]> {
		const checkedKind = z.parse(kindSchema, kind);
		const kindFolder = join(this.#root, checkedKind);
		const folderList =
			checkedKind === "repository"
				? await listNestedFolder(kindFolder)
				: await listFolder(kindFolder);
		const keyList = await Promise.all(
			folderList.map(async (key) =>
				(await hasRecord(join(kindFolder, key))) ? [key] : [],
			),
		);
		return keyList.flat().sort();
	}

	async get(recordFile: RecordFile): Promise<GetResult> {
		const checkedFile = z.parse(recordFileSchema, recordFile);
		const text = await readText(this.locate(checkedFile));
		return text === undefined ? notFound : { text, version: hashText(text) };
	}

	async upsert(
		recordFile: RecordFile,
		text: string,
		params: UpsertParams,
	): Promise<UpsertResult> {
		const checkedFile = z.parse(recordFileSchema, recordFile);
		const checkedText = z.parse(textSchema, text);
		const checkedParams = z.parse(upsertParamsSchema, params);
		const path = this.locate(checkedFile);
		return checkedParams.ifVersion === absent
			? create(path, checkedText)
			: replace(path, checkedText, checkedParams);
	}

	locate(recordFile: RecordFile): string {
		const checkedFile = z.parse(recordFileSchema, recordFile);
		return join(
			this.#root,
			checkedFile.kind,
			checkedFile.key,
			nameByFile[checkedFile.file],
		);
	}
}
