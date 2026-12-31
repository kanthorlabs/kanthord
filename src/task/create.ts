import { randomUUIDv7 } from "node:crypto";
import { resolve } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import { refuseConnection } from "../connection.ts";
import type { Failure, Refusal, Rejection } from "../error.ts";
import { listInlineCommentLine } from "../frontmatter.ts";
import { keySchema } from "../key.ts";
import { getProject } from "../project/get.ts";
import { type Project, projectArgumentSchema } from "../project/record.ts";
import { load } from "../store/load.ts";
import { open } from "../store/open.ts";
import { absent, notFound, type Store } from "../store/store.ts";
import { listWaiting, type Waiting } from "./ready.ts";
import {
	readDraft,
	readStored,
	renderRecord,
	stateSchema,
	type TaskDraft,
	type TaskRecord,
	type TaskState,
} from "./record.ts";
import {
	refuseBinding,
	refuseComment,
	refuseFile,
	refuseUnmatched,
} from "./refusal.ts";
import { timeSchema } from "./time.ts";
import { type Target, verifyTask } from "./verify.ts";

const urlSchema = z.string().min(1);

const requestSchema = z.strictObject({
	file: z.string().min(1),
	project: projectArgumentSchema,
	worker: keySchema.optional(),
	availableAt: z.string().optional(),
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

type Printed = {
	criterion: Record<string, string>;
	state: TaskState;
	waiting: Waiting[];
};

export type Task = Omit<TaskRecord, "criterion"> & Printed;

type Created = { task: Task };

type Resolution = { project: Project; path: string };

type Resolved = { failureList: Failure[]; target: Target | undefined };

type Sound = { draft: TaskDraft };

type Checked = Sound | Rejection;

type TaskText = { key: string; state: string; record: string };

const reject = ({ failure }: Refusal): Rejection => ({
	failureList: [failure],
});

const checkForm = (path: string, text: string): Checked => {
	const read = readDraft(text);
	if (read === undefined) return reject(refuseFile(path, undefined));
	const refusalList = [
		...read.propertyList.map((property) => refuseFile(path, property)),
		...read.unmatchedList.map((key) => refuseUnmatched(path, key)),
		...listInlineCommentLine(text).map((line) => refuseComment(path, line)),
	];
	const failureList = refusalList.map(({ failure }) => failure);
	const { record } = read;
	const isWrong = record === undefined || failureList.length > 0;
	return isWrong ? { failureList } : { draft: record };
};

const resolveBinding = (
	draft: TaskDraft,
	{ project, path }: Resolution,
): Resolved => {
	const { repository, llm } = draft.bindings;
	const { bindings } = project.state;
	const bound = bindings.repository.find(
		({ name }) => name === repository.name,
	);
	const hasModel = bindings.llm.some(({ name }) => name === llm.name);
	const unknownList = [
		...(bound
			? []
			: [{ kind: "repository", binding: repository.name } as const]),
		...(hasModel ? [] : [{ kind: "llm", binding: llm.name } as const]),
	];
	const failureList = unknownList.map(
		(unknown) => refuseBinding(path, unknown).failure,
	);
	const target = bound && {
		repository: bound.repository,
		branch: repository.ref_target ?? bound.ref_base,
	};
	return { failureList, target };
};

const createState = ({ worker, availableAt }: Request) => {
	const now = Date.now();
	return stateSchema.parse({
		status: "pending",
		worker_id: worker ?? null,
		execution_id: null,
		used_time: 0,
		used_retry: 0,
		available_at:
			availableAt === undefined ? now : z.parse(timeSchema, availableAt),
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
): Promise<Created | Rejection> => {
	const checkedUrl = z.parse(urlSchema, url);
	const checkedRequest = z.parse(requestSchema, request);
	const path = resolve(checkedRequest.file);
	const text = await load(path).catch(() => notFound);
	if (text === notFound) return reject(refuseFile(path, undefined));
	const form = checkForm(path, text);
	if ("failureList" in form) return form;
	const found = await getProject(checkedUrl, checkedRequest.project);
	if ("failure" in found) return reject(found);
	const { project } = found;
	const { draft } = form;
	const { failureList, target } = resolveBinding(draft, { project, path });
	const verified = await verifyTask(checkedUrl, {
		file: path,
		project_id: project.id,
		name: draft.name,
		dependencies: draft.dependencies,
		target,
	});
	if ("failure" in verified) return reject(verified);
	const wrongList = [...failureList, ...verified.failureList];
	if (target === undefined || wrongList.length > 0) {
		return { failureList: wrongList };
	}
	const { repository, llm } = draft.bindings;
	const resolved: TaskRecord = {
		...draft,
		id: `task_${randomUUIDv7()}`,
		project_id: project.id,
		bindings: {
			repository: { name: repository.name, ref_target: target.branch },
			llm,
		},
	};
	const record = renderRecord(resolved);
	const stored = readStored(record);
	if (!("record" in stored)) return reject(refuseFile(path, stored.property));
	const changed = comparedList.find(
		(property) =>
			!isDeepStrictEqual(stored.record[property], resolved[property]),
	);
	if (changed !== undefined) return reject(refuseFile(path, changed));
	const state = createState(checkedRequest);
	const isWritten = await writeTask(open(checkedUrl), {
		key: `${project.id}/${resolved.id}`,
		state: `${JSON.stringify(state, null, 2)}\n`,
		record,
	}).catch(() => false);
	if (!isWritten) return reject(refuseConnection(checkedUrl));
	const waiting = listWaiting(state, {
		project_status: project.state.status,
		dependencyList: [],
		now: Date.now(),
	});
	const criterion = Object.fromEntries(stored.record.criterion);
	return { task: { ...stored.record, criterion, state, waiting } };
};
