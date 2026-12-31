import { randomUUIDv7 } from "node:crypto";
import { z } from "zod";
import { refuseConnection } from "../connection.ts";
import type { Refusal } from "../error.ts";
import { type Block, storeBlock } from "../execution/block.ts";
import { noteSchema } from "../execution/record.ts";
import { keySchema } from "../key.ts";
import { projectIdSchema } from "../project/record.ts";
import { open } from "../store/open.ts";
import { notFound, type Store } from "../store/store.ts";
import { getTask, refuseUnknown } from "./get.ts";
import type { Task, TaskEntry } from "./read.ts";
import { circumstanceSchema } from "./ready.ts";
import {
	readState,
	type TaskState,
	taskArgumentSchema,
	taskIdSchema,
} from "./record.ts";
import {
	refuseConflict,
	refuseFile,
	refuseLocked,
	refuseStatus,
} from "./refusal.ts";
import { refused, type TransitionRequest, transition } from "./transition.ts";

const urlSchema = z.string().min(1);

const roundLimit = 10;

export const changeRequestSchema = z.discriminatedUnion("command", [
	z.strictObject({
		task: taskArgumentSchema,
		command: z.enum(["pause", "resume", "discard"]),
	}),
	z.strictObject({
		task: taskArgumentSchema,
		command: z.literal("block"),
		note: noteSchema,
	}),
	z.strictObject({
		task: taskArgumentSchema,
		command: z.literal("unblock"),
		isFresh: z.boolean(),
	}),
	z.strictObject({
		task: taskArgumentSchema,
		command: z.literal("update"),
		worker_id: keySchema.optional(),
		available_at: z.number().optional(),
	}),
]);

export type ChangeRequest = z.infer<typeof changeRequestSchema>;

const moveSchema = z.strictObject({
	command: z.enum(["start", "stop"]),
	id: taskIdSchema,
	project_id: projectIdSchema,
	dependencyList: circumstanceSchema.shape.dependencyList,
});

type Move = z.infer<typeof moveSchema>;

type Change = {
	task: string;
	key: string;
	step: TransitionRequest;
	block?: Block;
};

type Owner = Pick<Block, "project_id" | "task_id">;

type Round = { text: string; version: string };

type Disallowed = { status: TaskState["status"] };

const ownerSchema = z.strictObject({
	project_id: projectIdSchema,
	task_id: taskIdSchema,
});

type Removed = { task: Task | undefined };

const locateState = (key: string) =>
	({ kind: "task", key, file: "state" }) as const;

const refuseMissing = async (store: Store, { task, key }: Change) => {
	const record = await store.get({ kind: "task", key, file: "record" });
	return record === notFound
		? refuseUnknown(task)
		: refuseFile(store.locate(locateState(key)), undefined);
};

const readRound = async (
	store: Store,
	change: Change,
): Promise<Round | Disallowed | Refusal> => {
	const { key, step } = change;
	const stateFile = locateState(key);
	const found = await store.get(stateFile);
	if (found === notFound) return refuseMissing(store, change);
	const read = readState(found.text);
	if (!("state" in read)) {
		return refuseFile(store.locate(stateFile), read.property);
	}
	const next = transition(read.state, step);
	if (next === refused) return { status: read.state.status };
	const text = `${JSON.stringify(next.state, null, 2)}\n`;
	return { text, version: found.version };
};

const writeBlock = async (
	url: string,
	{ block }: Change,
): Promise<Refusal | undefined> => {
	if (block === undefined) return undefined;
	const isStored = await storeBlock(url, block);
	return isStored ? undefined : refuseConnection(url);
};

const writeState = async (
	url: string,
	change: Change,
): Promise<Disallowed | Refusal | undefined> => {
	const store = open(url);
	const stateFile = locateState(change.key);
	for (let round = 0; round < roundLimit; round += 1) {
		const next = await readRound(store, change);
		if (!("text" in next)) return next;
		const failed = round === 0 ? await writeBlock(url, change) : undefined;
		if (failed !== undefined) return failed;
		const ifVersion = next.version;
		const result = await store.upsert(stateFile, next.text, { ifVersion });
		if (result === "locked") return refuseLocked(store.locate(stateFile));
		if (result === "written") return undefined;
	}
	return refuseConflict(store.locate(stateFile));
};

const readChange = (
	request: ChangeRequest,
	{ project_id, task_id }: Owner,
): Change => {
	const { task } = request;
	const key = `${project_id}/${task_id}`;
	if (request.command === "block") {
		const id = `execution_${randomUUIDv7()}` as const;
		const step = { command: request.command, execution_id: id };
		const block = { id, project_id, task_id, note: request.note };
		return { task, key, step, block };
	}
	if (request.command === "unblock") {
		const { command, isFresh } = request;
		return { task, key, step: { command, isFresh } };
	}
	if (request.command === "update") {
		const { command, worker_id, available_at } = request;
		return { task, key, step: { command, worker_id, available_at } };
	}
	return { task, key, step: { command: request.command } };
};

export const changeTask = async (
	url: string,
	request: ChangeRequest,
): Promise<TaskEntry> => {
	const checkedUrl = z.parse(urlSchema, url);
	const checkedRequest = z.parse(changeRequestSchema, request);
	const found = await getTask(checkedUrl, checkedRequest.task);
	if ("failure" in found) return found;
	const { id, project_id } = found.task;
	const change = readChange(checkedRequest, { project_id, task_id: id });
	const result = await writeState(checkedUrl, change).catch(() =>
		refuseConnection(checkedUrl),
	);
	if (result === undefined) return getTask(checkedUrl, id);
	return "failure" in result
		? result
		: refuseStatus(id, {
				command: `task ${checkedRequest.command}`,
				status: result.status,
			});
};

const removeState = async (
	url: string,
	{ project_id, task_id }: Owner,
): Promise<Removed | Disallowed | Refusal> => {
	const store = open(url);
	const key = `${project_id}/${task_id}`;
	const stateFile = locateState(key);
	const step = { command: "delete" } as const;
	let task: Task | undefined;
	for (let round = 0; round < roundLimit; round += 1) {
		const next = await readRound(store, { task: task_id, key, step });
		const isRemoved =
			"failure" in next && next.failure.code === "error.store.task.unknown";
		if (isRemoved) return { task };
		if (!("text" in next)) return next;
		const ifVersion = next.version;
		const result = await store.delete(stateFile, { ifVersion });
		if (result === "locked") return refuseLocked(store.locate(stateFile));
		if (result === "deleted") return { task };
		const again = await getTask(url, task_id);
		if ("task" in again) task = again.task;
	}
	return refuseConflict(store.locate(stateFile));
};

export const removeTask = async (
	url: string,
	owner: Owner,
): Promise<Removed | Refusal> => {
	const checkedUrl = z.parse(urlSchema, url);
	const checkedOwner = z.parse(ownerSchema, owner);
	const result = await removeState(checkedUrl, checkedOwner).catch(() =>
		refuseConnection(checkedUrl),
	);
	return "status" in result
		? refuseStatus(checkedOwner.task_id, {
				command: "task delete",
				status: result.status,
			})
		: result;
};

const readStep = ({ command, dependencyList }: Move): TransitionRequest =>
	command === "start"
		? { command, project_status: "started", dependencyList }
		: { command };

export const moveTask = async (
	url: string,
	move: Move,
): Promise<Refusal | undefined> => {
	const checkedUrl = z.parse(urlSchema, url);
	const checkedMove = z.parse(moveSchema, move);
	const { id, project_id } = checkedMove;
	const step = readStep(checkedMove);
	const change = { task: id, key: `${project_id}/${id}`, step };
	const result = await writeState(checkedUrl, change).catch(() =>
		refuseConnection(checkedUrl),
	);
	return result !== undefined && "failure" in result ? result : undefined;
};
