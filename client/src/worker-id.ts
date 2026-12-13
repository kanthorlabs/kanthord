import { randomUUID } from "node:crypto";
import { rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { idOf, newId } from "@kanthord/contracts/src/v1/id.ts";
import { contractVersion } from "@kanthord/contracts/src/v1/record.ts";
import { z } from "zod";
import { readDirectoryFile } from "./directory-file.ts";

const workerFile = "worker.json";
const indentation = "\t";

const WorkerFile = z.strictObject({
	version: z.literal(contractVersion),
	worker: z.array(idOf("worker")),
});

const readIdList = async (path: string): Promise<string[]> =>
	(await readDirectoryFile(path, WorkerFile))?.worker ?? [];

export const workerIdListOf = async (
	place: string,
	size: number,
): Promise<string[]> => {
	const directory = z.parse(z.string(), place);
	const count = z.parse(z.int().nonnegative(), size);
	const path = join(directory, workerFile);
	const known = await readIdList(path);
	const idList = Array.from(
		{ length: Math.max(count, known.length) },
		(_, position) => known[position] ?? newId("worker"),
	);
	const draft = join(directory, `.${randomUUID()}`);
	await writeFile(
		draft,
		`${JSON.stringify({ version: contractVersion, worker: idList }, null, indentation)}\n`,
	);
	await rename(draft, path);
	return idList;
};
