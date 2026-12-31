import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import { refuseConnection } from "../connection.ts";
import type { Failure, Refusal, Rejection } from "../error.ts";
import { keySchema } from "../key.ts";
import { getProject } from "../project/get.ts";
import { open } from "../store/open.ts";
import { notFound, type Store } from "../store/store.ts";
import { changeTask } from "./change.ts";
import {
	findChanged,
	type Given,
	type Rendered,
	readGiven,
	renderChecked,
	resolveBinding,
	resolveTarget,
} from "./check.ts";
import { getTask, refuseUnknown } from "./get.ts";
import type { Task, TaskEntry } from "./read.ts";
import {
	readStored,
	type TaskDraft,
	type TaskRecord,
	type TaskState,
	taskArgumentSchema,
	type taskIdSchema,
} from "./record.ts";
import {
	refuseConflict,
	refuseFile,
	refuseImmutable,
	refuseLocked,
	refuseStatus,
} from "./refusal.ts";
import { timeSchema } from "./time.ts";
import { refused, transition } from "./transition.ts";
import { verifyTaskList } from "./verify.ts";

const urlSchema = z.string().min(1);

const roundLimit = 10;

export const updateRequestSchema = z.strictObject({
	task: taskArgumentSchema,
	file: z.string().min(1).optional(),
	worker: keySchema.optional(),
	availableAt: z.string().optional(),
});

export type UpdateRequest = z.infer<typeof updateRequestSchema>;

type Valid = { task: Task };

type Updated = Valid | Rejection;

type TaskId = z.infer<typeof taskIdSchema>;

type Source = { id: TaskId; file: string | undefined };

type Replacing = { id: TaskId; given: Given };

type StoredParams = { record: TaskRecord; state: TaskState };

type CheckParams = { path: string; record: TaskRecord };

type Planning = { given: Given; stored: StoredParams };

type Round = { rendered: Rendered; version: string };

const reject = ({ failure }: Refusal): Rejection => ({
	failureList: [failure],
});

const readOutput = (entry: TaskEntry): Updated =>
	"failure" in entry ? reject(entry) : entry;

const locateRecord = ({ project_id, id }: TaskRecord | Task) =>
	({ kind: "task", key: `${project_id}/${id}`, file: "record" }) as const;

const readFixed = ({
	version,
	name,
	kind,
	labels,
	dependencies,
	bindings,
}: TaskRecord) => ({
	version,
	name,
	kind,
	labels,
	dependencies,
	"bindings.repository.name": bindings.repository.name,
	"bindings.repository.ref_target": bindings.repository.ref_target,
	"bindings.llm.name": bindings.llm.name,
});

const listImmutable = (
	path: string,
	next: TaskRecord,
	params: StoredParams,
): Failure[] => {
	const { record, state } = params;
	const nextByProperty = new Map(Object.entries(readFixed(next)));
	const fixedList = Object.entries(readFixed(record)).flatMap(
		([property, value]) =>
			isDeepStrictEqual(value, nextByProperty.get(property)) ? [] : [property],
	);
	const isTypeHeld =
		state.execution_id !== null && next.coding.type !== record.coding.type;
	const propertyList = isTypeHeld ? [...fixedList, "coding.type"] : fixedList;
	return propertyList.map(
		(property) => refuseImmutable(path, property).failure,
	);
};

const checkProject = async (
	url: string,
	draft: TaskDraft,
	params: CheckParams,
): Promise<Rejection> => {
	const { path, record } = params;
	const found = await getProject(url, record.project_id);
	if ("failure" in found) return reject(found);
	const { bindings } = found.project.state;
	const { failureList, target } = resolveBinding(draft, { bindings, path });
	const { ref_target } = record.bindings.repository;
	const branch = draft.bindings.repository.ref_target ?? ref_target;
	const request = {
		file: path,
		name: draft.name,
		isTaken: false,
		dependencies: [],
		target: target && { ...target, branch },
	};
	const graph = { nodeByName: new Map() };
	const verified = await verifyTaskList(url, [request], graph);
	if ("failure" in verified) return reject(verified);
	const verifiedList = verified.rejectionList.flatMap(
		(rejection) => rejection.failureList,
	);
	return { failureList: [...failureList, ...verifiedList] };
};

const planRecord = async (
	url: string,
	{ given, stored }: Planning,
): Promise<Rendered | Rejection | undefined> => {
	const { path, draft, failureList } = given;
	if (draft === undefined) return { failureList };
	const { record } = stored;
	const { id, project_id } = record;
	const { ref_target } = record.bindings.repository;
	const next = { ...resolveTarget(draft, ref_target), id, project_id };
	const immutableList = listImmutable(path, next, stored);
	if (failureList.length > 0) {
		return { failureList: [...failureList, ...immutableList] };
	}
	const checked = await checkProject(url, draft, { path, record });
	const planned = renderChecked(path, next);
	const faultList = [
		...checked.failureList,
		...planned.failureList,
		...immutableList,
	];
	if (faultList.length > 0) return { failureList: faultList };
	return findChanged(record, next) === undefined ? undefined : planned.rendered;
};

const readRound = async (
	url: string,
	{ id, given }: Replacing,
): Promise<Round | Rejection | undefined> => {
	const found = await getTask(url, id);
	if ("failure" in found) return reject(found);
	const { state } = found.task;
	if (transition(state, { command: "update" }) === refused) {
		const denied = { command: "task update", status: state.status };
		return reject(refuseStatus(id, denied));
	}
	const store = open(url);
	const recordFile = locateRecord(found.task);
	const text = await store.get(recordFile);
	if (text === notFound) return reject(refuseUnknown(id));
	const read = readStored(text.text);
	if (!("record" in read)) {
		return reject(refuseFile(store.locate(recordFile), read.property));
	}
	const stored = { record: read.record, state };
	const planned = await planRecord(url, { given, stored });
	if (planned === undefined || "failureList" in planned) return planned;
	return { rendered: planned, version: text.version };
};

const writeRound = async (store: Store, { rendered, version }: Round) => {
	const recordFile = locateRecord(rendered.record);
	const params = { ifVersion: version };
	const result = await store.upsert(recordFile, rendered.text, params);
	return { result, file: store.locate(recordFile) };
};

const replaceRecord = async (
	url: string,
	replacing: Replacing,
): Promise<Rejection | undefined> => {
	const store = open(url);
	let file = "";
	for (let round = 0; round < roundLimit; round += 1) {
		const next = await readRound(url, replacing);
		if (next === undefined || "failureList" in next) return next;
		const written = await writeRound(store, next);
		if (written.result === "written") return undefined;
		if (written.result === "locked") return reject(refuseLocked(written.file));
		file = written.file;
	}
	return reject(refuseConflict(file));
};

const updateRecord = async (
	url: string,
	{ id, file }: Source,
): Promise<Rejection | undefined> => {
	if (file === undefined) return undefined;
	const given = await readGiven(file);
	return replaceRecord(url, { id, given }).catch(() =>
		reject(refuseConnection(url)),
	);
};

export const updateTask = async (
	url: string,
	request: UpdateRequest,
): Promise<Updated> => {
	const checkedUrl = z.parse(urlSchema, url);
	const checkedRequest = z.parse(updateRequestSchema, request);
	const { task, file, worker, availableAt } = checkedRequest;
	const found = await getTask(checkedUrl, task);
	if ("failure" in found) return reject(found);
	const { id } = found.task;
	const replaced = await updateRecord(checkedUrl, { id, file });
	if (replaced !== undefined) return replaced;
	if (worker === undefined && availableAt === undefined) {
		return readOutput(await getTask(checkedUrl, id));
	}
	const changed = await changeTask(checkedUrl, {
		task: id,
		command: "update",
		worker_id: worker,
		available_at: z.parse(timeSchema.optional(), availableAt),
	});
	return readOutput(changed);
};
