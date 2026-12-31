import { z } from "zod";
import { refuseConnection } from "../connection.ts";
import type { Refusal } from "../error.ts";
import { keySchema } from "../key.ts";
import {
	projectIdSchema,
	stateSchema as projectStateSchema,
} from "../project/record.ts";
import { open } from "../store/open.ts";
import { notFound, type Store } from "../store/store.ts";
import { listWaiting, type Waiting } from "./ready.ts";
import {
	readState,
	readStored,
	type TaskRecord,
	type TaskState,
} from "./record.ts";
import { refuseFile } from "./refusal.ts";

const urlSchema = z.string().min(1);

export const holderSchema = z.strictObject({
	id: projectIdSchema,
	status: projectStateSchema.shape.status,
});

export type Holder = z.infer<typeof holderSchema>;

const readParamsSchema = z.strictObject({
	comingList: z.array(keySchema),
	isThrowKept: z.boolean().optional(),
});

type ReadParams = z.infer<typeof readParamsSchema>;

type Printed = {
	criterion: Record<string, string>;
	state: TaskState;
	waiting: Waiting[];
};

export type Task = Omit<TaskRecord, "criterion"> & Printed;

type Valid = { task: Task };

export type TaskEntry = Valid | Refusal;

export type Sound = { record: TaskRecord; state: TaskState; file: string };

type Circumstance = {
	project_status: Holder["status"];
	statusByName: Map<string, TaskState["status"]>;
};

const findMisplaced = (record: TaskRecord, key: string) => {
	const [projectId, taskId] = key.split("/");
	if (record.id !== taskId) return "id";
	return record.project_id === projectId ? undefined : "project_id";
};

const readTask = async (
	store: Store,
	key: string,
): Promise<Sound | Refusal | typeof notFound> => {
	const recordFile = { kind: "task", key, file: "record" } as const;
	const stateFile = { kind: "task", key, file: "state" } as const;
	const foundRecord = await store.get(recordFile);
	if (foundRecord === notFound) return notFound;
	const file = store.locate(recordFile);
	const stored = readStored(foundRecord.text);
	if (!("record" in stored)) return refuseFile(file, stored.property);
	const misplaced = findMisplaced(stored.record, key);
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
	return { record: stored.record, state: read.state, file };
};

const readRecordEntry = async (store: Store, key: string) => {
	const recordFile = { kind: "task", key, file: "record" } as const;
	const found = await store.get(recordFile).catch(() => undefined);
	if (found === undefined || found === notFound) return [];
	const stored = readStored(found.text);
	const isRead =
		"record" in stored && findMisplaced(stored.record, key) === undefined;
	return isRead ? [[key, stored.record] as const] : [];
};

export const readRecordList = async (
	url: string,
	projectId: string,
): Promise<Map<string, TaskRecord>> => {
	const checkedUrl = z.parse(urlSchema, url);
	const checkedId = z.parse(projectIdSchema, projectId);
	const store = open(checkedUrl);
	const keyList = await store.list({ kind: "task", parent: checkedId });
	const entryListList = await Promise.all(
		keyList.map((key) => readRecordEntry(store, key)),
	);
	return new Map(entryListList.flat());
};

const completeTask = (
	{ record, state, file }: Sound,
	{ project_status, statusByName }: Circumstance,
): TaskEntry => {
	const dependencyList = record.dependencies.flatMap((name) => {
		const status = statusByName.get(name);
		return status === undefined ? [] : [{ name, status }];
	});
	if (dependencyList.length < record.dependencies.length) {
		return refuseFile(file, "dependencies");
	}
	const waiting = listWaiting(state, {
		project_status,
		dependencyList,
		now: Date.now(),
	});
	const criterion = Object.fromEntries(record.criterion);
	return { task: { ...record, criterion, state, waiting } };
};

const mapSound = (readList: (Sound | Refusal)[]) =>
	new Map(
		readList
			.toReversed()
			.flatMap((read) =>
				"failure" in read ? [] : [[read.record.name, read] as const],
			),
	);

export const readSoundList = async (
	url: string,
	projectId: string,
): Promise<Map<string, Sound>> => {
	const checkedUrl = z.parse(urlSchema, url);
	const checkedId = z.parse(projectIdSchema, projectId);
	const store = open(checkedUrl);
	const keyList = await store.list({ kind: "task", parent: checkedId });
	const readList = await Promise.all(
		keyList.map((key) => readTask(store, key).catch(() => undefined)),
	);
	return mapSound(
		readList.flatMap((read) =>
			read === undefined || read === notFound ? [] : [read],
		),
	);
};

export const readTaskList = async (
	url: string,
	project: Holder,
	params: ReadParams = { comingList: [] },
): Promise<Map<string, TaskEntry>> => {
	const checkedUrl = z.parse(urlSchema, url);
	const checkedProject = z.parse(holderSchema, project);
	const checkedParams = z.parse(readParamsSchema, params);
	const store = open(checkedUrl);
	const { id, status: project_status } = checkedProject;
	const keyList = await store.list({ kind: "task", parent: id });
	const readList = await Promise.all(
		keyList.map(async (key) => {
			const reading = readTask(store, key);
			const read = checkedParams.isThrowKept
				? reading.catch(() => refuseConnection(checkedUrl))
				: reading;
			return { key, read: await read };
		}),
	);
	const foundList = readList.flatMap(({ key, read }) =>
		read === notFound ? [] : [{ key, read }],
	);
	const soundByName = mapSound(foundList.map(({ read }) => read));
	const statusByName = new Map<string, TaskState["status"]>([
		...checkedParams.comingList.map((name) => [name, "pending"] as const),
		...[...soundByName].map(
			([name, { state }]) => [name, state.status] as const,
		),
	]);
	const circumstance = { project_status, statusByName };
	return new Map(
		foundList.map(({ key, read }) => [
			key,
			"failure" in read ? read : completeTask(read, circumstance),
		]),
	);
};
