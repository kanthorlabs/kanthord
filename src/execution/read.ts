import { z } from "zod";
import type { Refusal } from "../error.ts";
import { open } from "../store/open.ts";
import { notFound } from "../store/store.ts";
import {
	type ExecutionRecord,
	type ExecutionState,
	readRecord,
	readState,
} from "./record.ts";
import { refuseFile } from "./refusal.ts";

const urlSchema = z.string().min(1);

const keySchema = z.string().min(1);

type Stated = { state: ExecutionState };

export type Execution = ExecutionRecord & Stated;

type Valid = { execution: Execution };

export type ExecutionEntry = Valid | Refusal;

const findMisplaced = (record: ExecutionRecord, key: string) => {
	const [, taskId, id] = key.split("/");
	if (record.id !== id) return "id";
	return record.task_id === taskId ? undefined : "task_id";
};

export const readExecution = async (
	url: string,
	key: string,
): Promise<ExecutionEntry | typeof notFound> => {
	const checkedUrl = z.parse(urlSchema, url);
	const checkedKey = z.parse(keySchema, key);
	const store = open(checkedUrl);
	const target = { kind: "execution", key: checkedKey } as const;
	const recordFile = { ...target, file: "record" } as const;
	const stateFile = { ...target, file: "state" } as const;
	const foundRecord = await store.get(recordFile);
	if (foundRecord === notFound) return notFound;
	const file = store.locate(recordFile);
	const stored = readRecord(foundRecord.text);
	if (!("record" in stored)) return refuseFile(file, stored.property);
	const misplaced = findMisplaced(stored.record, checkedKey);
	if (misplaced !== undefined) return refuseFile(file, misplaced);
	const foundState = await store.get(stateFile);
	if (foundState === notFound) {
		const again = await store.get(recordFile);
		return again === notFound
			? notFound
			: refuseFile(store.locate(stateFile), undefined);
	}
	const read = readState(foundState.text);
	if (!("state" in read)) {
		return refuseFile(store.locate(stateFile), read.property);
	}
	return { execution: { ...stored.record, state: read.state } };
};
