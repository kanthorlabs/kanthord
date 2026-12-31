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
import {
	readRecordList,
	readTaskList,
	type Task,
	type TaskEntry,
} from "./read.ts";
import { listWaiting } from "./ready.ts";
import {
	readDraft,
	readStored,
	renderRecord,
	stateSchema,
	type TaskDraft,
	type TaskRecord,
} from "./record.ts";
import {
	refuseBinding,
	refuseComment,
	refuseFile,
	refuseTaken,
	refuseUnmatched,
} from "./refusal.ts";
import { timeSchema } from "./time.ts";
import { type Target, verifyTaskList } from "./verify.ts";

const urlSchema = z.string().min(1);

const requestSchema = z.strictObject({
	fileList: z.array(z.string().min(1)).min(1),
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

type Created = { taskList: Task[] };

type Given = {
	path: string;
	name: string | undefined;
	draft: TaskDraft | undefined;
	failureList: Failure[];
};

type Repetition = { isRepeated: boolean };

type Named = Given & Repetition;

type Match = { isStored: boolean; entry: TaskEntry | undefined };

type Item = Named & Match;

type Holding = { url: string; project: Project };

type Resolution = { project: Project; path: string };

type Resolved = { failureList: Failure[]; target: Target | undefined };

type Drafted = { item: Item; draft: TaskDraft };

type Identified = { id: `task_${string}` };

type Fresh = Drafted & Resolved & Identified;

type Rendered = { record: TaskRecord; text: string };

type Planned = { failureList: Failure[]; rendered: Rendered | undefined };

type Owned = { item: Item };

type Plan = Planned & Owned;

type TaskText = { key: string; state: string; record: string };

type Storing = { url: string; project: Project; request: Request };

const reject = ({ failure }: Refusal): Rejection => ({
	failureList: [failure],
});

const readGiven = async (file: string): Promise<Given> => {
	const path = resolve(file);
	const text = await load(path).catch(() => notFound);
	const read = text === notFound ? undefined : readDraft(text);
	if (read === undefined) {
		const { failureList } = reject(refuseFile(path, undefined));
		return { path, name: undefined, draft: undefined, failureList };
	}
	const refusalList = [
		...read.propertyList.map((property) => refuseFile(path, property)),
		...read.unmatchedList.map((key) => refuseUnmatched(path, key)),
		...listInlineCommentLine(text).map((line) => refuseComment(path, line)),
	];
	const failureList = refusalList.map(({ failure }) => failure);
	const draft = failureList.length > 0 ? undefined : read.record;
	return { path, name: read.name, draft, failureList };
};

const markRepeated = (givenList: Given[]): Named[] => {
	const nameList = givenList.map(({ name }) => name);
	return givenList.map((given, index) => ({
		...given,
		isRepeated:
			given.name !== undefined && nameList.indexOf(given.name) < index,
	}));
};

const listRepeatedFailure = ({ path, name, isRepeated }: Named): Failure[] =>
	isRepeated && name !== undefined ? [refuseTaken(path, name).failure] : [];

const listFormFailure = (item: Named) => [
	...item.failureList,
	...listRepeatedFailure(item),
];

const resolveTarget = (draft: TaskDraft, branch: string) => {
	const { repository, llm } = draft.bindings;
	const ref_target = repository.ref_target ?? branch;
	const bindings = {
		repository: { name: repository.name, ref_target },
		llm,
	};
	return { ...draft, bindings };
};

const findChanged = (
	record: TaskRecord,
	given: Omit<TaskRecord, "id" | "project_id">,
) =>
	comparedList.find(
		(property) => !isDeepStrictEqual(record[property], given[property]),
	);

const findSame = (draft: TaskDraft, recordByKey: Map<string, TaskRecord>) => {
	const found = [...recordByKey].find(([, record]) => {
		const { ref_target } = record.bindings.repository;
		return !findChanged(record, resolveTarget(draft, ref_target));
	});
	return found?.[0];
};

const matchStored = async (
	namedList: Named[],
	{ url, project }: Holding,
): Promise<Item[]> => {
	const recordByKey = await readRecordList(url, project.id);
	const storedSet = new Set([...recordByKey.values()].map(({ name }) => name));
	const matchList = namedList.map((named) => ({
		named,
		key: named.draft && findSame(named.draft, recordByKey),
	}));
	const isMatched = matchList.some(({ key }) => key !== undefined);
	const entryByKey = isMatched
		? await readTaskList(url, {
				id: project.id,
				status: project.state.status,
			})
		: new Map<string, TaskEntry>();
	return matchList.map(({ named, key }) => ({
		...named,
		isStored: named.name !== undefined && storedSet.has(named.name),
		entry: key === undefined ? undefined : entryByKey.get(key),
	}));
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

const listFresh = (itemList: Item[], project: Project): Fresh[] => {
	const newList = itemList.flatMap((item) => {
		const { draft, entry } = item;
		return draft && !entry ? [{ item, draft }] : [];
	});
	const idList = newList.map(() => `task_${randomUUIDv7()}` as const).sort();
	return newList.flatMap(({ item, draft }, index) => {
		const id = idList[index];
		if (id === undefined) return [];
		const resolved = resolveBinding(draft, { project, path: item.path });
		return [{ ...resolved, item, draft, id }];
	});
};

const renderTask = (
	{ item, draft, id, target }: Fresh,
	project: Project,
): Planned => {
	if (target === undefined) return { failureList: [], rendered: undefined };
	const resolved: TaskRecord = {
		...resolveTarget(draft, target.branch),
		id,
		project_id: project.id,
	};
	const text = renderRecord(resolved);
	const stored = readStored(text);
	if (!("record" in stored)) {
		const { failureList } = reject(refuseFile(item.path, stored.property));
		return { failureList, rendered: undefined };
	}
	const changed = findChanged(stored.record, resolved);
	if (changed !== undefined) {
		const { failureList } = reject(refuseFile(item.path, changed));
		return { failureList, rendered: undefined };
	}
	return { failureList: [], rendered: { record: stored.record, text } };
};

const planTaskList = async (
	freshList: Fresh[],
	{ url, project }: Holding,
): Promise<Plan[] | Refusal> => {
	const requestList = freshList.map(({ item, draft, target }) => ({
		file: item.path,
		name: draft.name,
		isTaken: item.isRepeated || item.isStored,
		dependencies: draft.dependencies,
		target,
	}));
	const verified = await verifyTaskList(url, requestList);
	if ("failure" in verified) return verified;
	return freshList.map((fresh, index) => {
		const { failureList, rendered } = renderTask(fresh, project);
		const verifiedList = verified.rejectionList[index]?.failureList ?? [];
		return {
			item: fresh.item,
			failureList: [...fresh.failureList, ...verifiedList, ...failureList],
			rendered,
		};
	});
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

const storeTask = async (
	{ record, text }: Rendered,
	{ url, project, request }: Storing,
): Promise<Task | undefined> => {
	const state = createState(request);
	const isWritten = await writeTask(open(url), {
		key: `${project.id}/${record.id}`,
		state: `${JSON.stringify(state, null, 2)}\n`,
		record: text,
	}).catch(() => false);
	if (!isWritten) return undefined;
	const waiting = listWaiting(state, {
		project_status: project.state.status,
		dependencyList: [],
		now: Date.now(),
	});
	const criterion = Object.fromEntries(record.criterion);
	return { ...record, criterion, state, waiting };
};

const storeTaskList = async (
	itemList: Item[],
	storing: Storing,
): Promise<Created | Rejection> => {
	const { url, project } = storing;
	const freshList = listFresh(itemList, project);
	const planList = await planTaskList(freshList, { url, project }).catch(() =>
		refuseConnection(url),
	);
	if ("failure" in planList) return reject(planList);
	const planByItem = new Map(planList.map((plan) => [plan.item, plan]));
	const failureList = itemList.flatMap((item) => {
		const plan = planByItem.get(item);
		return plan ? plan.failureList : listFormFailure(item);
	});
	if (failureList.length > 0) return { failureList };
	const taskList: Task[] = [];
	for (const item of itemList) {
		if (item.entry && "task" in item.entry) {
			taskList.push(item.entry.task);
			continue;
		}
		const rendered = planByItem.get(item)?.rendered;
		const task = rendered && (await storeTask(rendered, storing));
		if (task === undefined) return reject(refuseConnection(url));
		taskList.push(task);
	}
	return { taskList };
};

export const createTaskList = async (
	url: string,
	request: Request,
): Promise<Created | Rejection> => {
	const checkedUrl = z.parse(urlSchema, url);
	const checkedRequest = z.parse(requestSchema, request);
	const givenList = await Promise.all(checkedRequest.fileList.map(readGiven));
	const namedList = markRepeated(givenList);
	if (namedList.every(({ draft }) => draft === undefined)) {
		return { failureList: namedList.flatMap(listFormFailure) };
	}
	const found = await getProject(checkedUrl, checkedRequest.project);
	if ("failure" in found) return reject(found);
	const holding = { url: checkedUrl, project: found.project };
	const itemList = await matchStored(namedList, holding).catch(() =>
		refuseConnection(checkedUrl),
	);
	if ("failure" in itemList) return reject(itemList);
	const broken = itemList
		.map(({ entry }) => entry)
		.find((entry) => entry !== undefined && "failure" in entry);
	if (broken !== undefined && "failure" in broken) return reject(broken);
	return storeTaskList(itemList, { ...holding, request: checkedRequest });
};
