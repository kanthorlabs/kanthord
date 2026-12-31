import { randomUUIDv7 } from "node:crypto";
import { resolve } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import { refuseConnection } from "../connection.ts";
import type { Refusal } from "../error.ts";
import { getProject } from "../project/get.ts";
import { type Project, projectArgumentSchema } from "../project/record.ts";
import { load } from "../store/load.ts";
import { open } from "../store/open.ts";
import { absent, notFound, type Store } from "../store/store.ts";
import {
	readDraft,
	readStored,
	renderRecord,
	stateSchema,
	type TaskDraft,
	type TaskRecord,
	type TaskState,
} from "./record.ts";
import { refuseBinding, refuseFile } from "./refusal.ts";
import { verifyTask } from "./verify.ts";

const urlSchema = z.string().min(1);

const requestSchema = z.strictObject({
	file: z.string().min(1),
	project: projectArgumentSchema,
});

type Request = z.infer<typeof requestSchema>;

const comparedList = [
	"version",
	"name",
	"kind",
	"labels",
	"dependencies",
	"bindings",
	"limits_time",
	"limits_retry",
	"coding",
	"verification",
	"title",
	"requirement",
	"criterion",
] as const;

type Waiting = { reason: "project_stopped" };

type Printed = {
	criterion: Record<string, string>;
	state: TaskState;
	waiting: Waiting[];
};

export type Task = Omit<TaskRecord, "criterion"> & Printed;

type Created = { task: Task };

type Resolution = { project: Project; path: string };

type Resolved = { record: TaskRecord; repository: string };

type TaskText = { key: string; state: string; record: string };

const resolveDraft = (
	draft: TaskDraft,
	{ project, path }: Resolution,
): Resolved | Refusal => {
	const { repository, llm } = draft.bindings;
	const { bindings } = project.state;
	const bound = bindings.repository.find(
		({ name }) => name === repository.name,
	);
	if (bound === undefined) {
		return refuseBinding(path, {
			kind: "repository",
			binding: repository.name,
		});
	}
	if (!bindings.llm.some(({ name }) => name === llm.name)) {
		return refuseBinding(path, { kind: "llm", binding: llm.name });
	}
	const ref_target = repository.ref_target ?? bound.ref_base;
	const record = {
		...draft,
		id: `task_${randomUUIDv7()}` as const,
		project_id: project.id,
		bindings: { repository: { name: repository.name, ref_target }, llm },
	};
	return { record, repository: bound.repository };
};

const createState = () => {
	const now = Date.now();
	return stateSchema.parse({
		status: "pending",
		worker_id: null,
		execution_id: null,
		used_time: 0,
		used_retry: 0,
		available_at: now,
		updated_at: now,
	});
};

const writeTask = async (store: Store, { key, state, record }: TaskText) => {
	const target = { kind: "task", key } as const;
	const params = { ifVersion: absent };
	const first = await store.upsert({ ...target, file: "state" }, state, params);
	if (first !== "written") return false;
	const last = await store.upsert(
		{ ...target, file: "record" },
		record,
		params,
	);
	return last === "written";
};

export const createTask = async (
	url: string,
	request: Request,
): Promise<Created | Refusal> => {
	const checkedUrl = z.parse(urlSchema, url);
	const checkedRequest = z.parse(requestSchema, request);
	const found = await getProject(checkedUrl, checkedRequest.project);
	if ("failure" in found) return found;
	const { project } = found;
	const path = resolve(checkedRequest.file);
	const text = await load(path).catch(() => notFound);
	if (text === notFound) return refuseFile(path, undefined);
	const draft = readDraft(text);
	if (!("record" in draft)) return refuseFile(path, draft.property);
	const resolved = resolveDraft(draft.record, { project, path });
	if ("failure" in resolved) return resolved;
	const record = renderRecord(resolved.record);
	const stored = readStored(record);
	if (!("record" in stored)) return refuseFile(path, stored.property);
	const changed = comparedList.find(
		(property) =>
			!isDeepStrictEqual(stored.record[property], resolved.record[property]),
	);
	if (changed !== undefined) return refuseFile(path, changed);
	const refused = await verifyTask(checkedUrl, {
		file: path,
		repository: resolved.repository,
		record: stored.record,
	});
	if (refused !== undefined) return refused;
	const state = createState();
	const isWritten = await writeTask(open(checkedUrl), {
		key: `${project.id}/${resolved.record.id}`,
		state: `${JSON.stringify(state, null, 2)}\n`,
		record,
	}).catch(() => false);
	if (!isWritten) return refuseConnection(checkedUrl);
	const waiting: Waiting[] =
		project.state.status === "stopped" ? [{ reason: "project_stopped" }] : [];
	const criterion = Object.fromEntries(stored.record.criterion);
	return { task: { ...stored.record, criterion, state, waiting } };
};
