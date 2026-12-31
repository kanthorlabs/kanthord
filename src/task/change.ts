import { z } from "zod";
import { refuseConnection } from "../connection.ts";
import type { Refusal } from "../error.ts";
import { open } from "../store/open.ts";
import { notFound, type Store } from "../store/store.ts";
import { getTask, refuseUnknown } from "./get.ts";
import type { TaskEntry } from "./read.ts";
import { readState, taskArgumentSchema } from "./record.ts";
import { refuseFile, refuseStatus } from "./refusal.ts";
import { refused, transition } from "./transition.ts";

const urlSchema = z.string().min(1);

const roundLimit = 10;

const requestSchema = z.strictObject({
	task: taskArgumentSchema,
	command: z.enum(["pause", "resume"]),
});

type Request = z.infer<typeof requestSchema>;

type Identity = { id: string; key: string };

type Change = Request & Identity;

type Round = { text: string; version: string };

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
): Promise<Round | Refusal> => {
	const { id, key, command } = change;
	const stateFile = locateState(key);
	const found = await store.get(stateFile);
	if (found === notFound) return refuseMissing(store, change);
	const read = readState(found.text);
	if (!("state" in read)) {
		return refuseFile(store.locate(stateFile), read.property);
	}
	const next = transition(read.state, { command });
	if (next === refused) {
		const { status } = read.state;
		return refuseStatus(id, { command: `task ${command}`, status });
	}
	const text = `${JSON.stringify(next.state, null, 2)}\n`;
	return { text, version: found.version };
};

const refuseLocked = (file: string): Refusal => ({
	failure: {
		code: "error.store.task.locked",
		message: "The file is locked.",
		detail: { file },
	},
});

const refuseConflict = (file: string): Refusal => ({
	failure: {
		code: "error.store.task.conflict",
		message: "Other commands changed the file each time.",
		detail: { file },
	},
});

const writeState = async (
	store: Store,
	change: Change,
): Promise<Refusal | undefined> => {
	const stateFile = locateState(change.key);
	for (let round = 0; round < roundLimit; round += 1) {
		const next = await readRound(store, change);
		if ("failure" in next) return next;
		const ifVersion = next.version;
		const result = await store.upsert(stateFile, next.text, { ifVersion });
		if (result === "locked") return refuseLocked(store.locate(stateFile));
		if (result === "written") return undefined;
	}
	return refuseConflict(store.locate(stateFile));
};

export const changeTask = async (
	url: string,
	request: Request,
): Promise<TaskEntry> => {
	const checkedUrl = z.parse(urlSchema, url);
	const checkedRequest = z.parse(requestSchema, request);
	const found = await getTask(checkedUrl, checkedRequest.task);
	if ("failure" in found) return found;
	const { id, project_id } = found.task;
	const change = { ...checkedRequest, id, key: `${project_id}/${id}` };
	const failed = await writeState(open(checkedUrl), change).catch(() =>
		refuseConnection(checkedUrl),
	);
	return failed ?? getTask(checkedUrl, id);
};
