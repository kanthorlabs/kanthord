import { randomUUID } from "node:crypto";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { idOf, newId } from "@kanthord/contracts/src/v1/id.ts";
import { contractVersion } from "@kanthord/contracts/src/v1/record.ts";
import { z } from "zod";

const workerFile = "worker.json";
const indentation = "\t";

const WorkerFile = z.strictObject({
	version: z.literal(contractVersion),
	worker: z.array(idOf("worker")),
});

const readIdList = (path: string): string[] =>
	existsSync(path)
		? WorkerFile.parse(JSON.parse(readFileSync(path, "utf8"))).worker
		: [];

export const workerIdListOf = (directory: string, count: number): string[] => {
	const path = join(directory, workerFile);
	const known = readIdList(path);
	const idList = Array.from(
		{ length: Math.max(count, known.length) },
		(_, position) => known[position] ?? newId("worker"),
	);
	const draft = join(directory, `.${randomUUID()}`);
	writeFileSync(
		draft,
		`${JSON.stringify({ version: contractVersion, worker: idList }, null, indentation)}\n`,
	);
	renameSync(draft, path);
	return idList.slice(0, count);
};
