import { resolve } from "node:path";
import { z } from "zod";
import type { Refusal } from "../error.ts";
import { load } from "../store/load.ts";
import { notFound } from "../store/store.ts";
import {
	type ProjectDraft,
	type ProjectRecord,
	readDraft,
	readStored,
	recordSchema,
	renderRecord,
} from "./record.ts";
import { refuseFile } from "./refusal.ts";

const fileSchema = z.string().min(1);

const comparedList = ["title", "objective", "key_results"] as const;

export type ProjectFile = { path: string; draft: ProjectDraft };

type Rendered = { text: string; record: ProjectRecord };

export const readProjectFile = async (
	file: string,
): Promise<ProjectFile | Refusal> => {
	const checkedFile = z.parse(fileSchema, file);
	const path = resolve(checkedFile);
	const text = await load(path).catch(() => notFound);
	if (text === notFound) return refuseFile(path, undefined);
	const read = readDraft(text);
	if (!("record" in read)) return refuseFile(path, read.property);
	return { path, draft: read.record };
};

export const renderChecked = (
	path: string,
	record: ProjectRecord,
): Rendered | Refusal => {
	const checkedPath = z.parse(fileSchema, path);
	const checkedRecord = z.parse(recordSchema, record);
	const text = renderRecord(checkedRecord);
	const stored = readStored(text);
	if (!("record" in stored)) return refuseFile(checkedPath, stored.property);
	const changed = comparedList.find(
		(property) =>
			JSON.stringify(stored.record[property]) !==
			JSON.stringify(checkedRecord[property]),
	);
	if (changed !== undefined) return refuseFile(checkedPath, changed);
	return { text, record: stored.record };
};
