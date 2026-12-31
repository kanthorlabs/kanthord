import { randomUUIDv7 } from "node:crypto";
import { z } from "zod";
import { refuseConnection } from "../connection.ts";
import type { Failure, Refusal, Rejection } from "../error.ts";
import { keySchema } from "../key.ts";
import { getProject } from "../project/get.ts";
import { type Project, projectArgumentSchema } from "../project/record.ts";
import { open } from "../store/open.ts";
import { absent, type Store } from "../store/store.ts";
import {
	findChanged,
	type Given,
	type Planned,
	type Rendered,
	type Resolved,
	readGiven,
	renderChecked,
	resolveBinding,
	resolveTarget,
} from "./check.ts";
import {
	readRecordList,
	readSoundList,
	readTaskList,
	type Sound,
	type Task,
	type TaskEntry,
} from "./read.ts";
import { listWaiting } from "./ready.ts";
import { stateSchema, type TaskDraft, type TaskRecord } from "./record.ts";
import { refuseTaken } from "./refusal.ts";
import { timeSchema } from "./time.ts";
import { refused, transition } from "./transition.ts";
import { type Target, type TaskNode, verifyTaskList } from "./verify.ts";

const urlSchema = z.string().min(1);

const requestSchema = z.strictObject({
	fileList: z.array(z.string().min(1)).min(1),
	project: projectArgumentSchema,
	worker: keySchema.optional(),
	availableAt: z.string().optional(),
});

type Request = z.infer<typeof requestSchema>;

type Created = { taskList: Task[] };

type Repetition = { isRepeated: boolean };

type Named = Given & Repetition;

type Match = { isStored: boolean; entry: TaskEntry | undefined };

type Item = Named & Match;

type Matched = { itemList: Item[]; soundByName: Map<string, Sound> };

type Walk = {
	newByName: Map<string, Item>;
	seenSet: Set<Item>;
	orderedSet: Set<Item>;
};

type Holding = { url: string; project: Project };

type Drafted = { item: Item; draft: TaskDraft };

type Identified = { id: `task_${string}` };

type Fresh = Drafted & Resolved & Identified;

type Owned = { item: Item };

type Plan = Planned & Owned;

type TaskText = { key: string; state: string; record: string };

type Graph = {
	itemList: Item[];
	soundByName: Map<string, Sound>;
	project: Project;
};

type Planning = {
	url: string;
	project: Project;
	nodeByName: Map<string, TaskNode>;
};

type Storing = {
	url: string;
	project: Project;
	request: Request;
	soundByName: Map<string, Sound>;
};

const reject = ({ failure }: Refusal): Rejection => ({
	failureList: [failure],
});

const dropFaulty = (given: Given): Given =>
	given.failureList.length > 0 ? { ...given, draft: undefined } : given;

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
): Promise<Matched> => {
	const recordByKey = await readRecordList(url, project.id);
	const storedSet = new Set([...recordByKey.values()].map(({ name }) => name));
	const matchList = namedList.map((named) => ({
		named,
		key: named.draft && findSame(named.draft, recordByKey),
	}));
	const isMatched = matchList.some(({ key }) => key !== undefined);
	const comingList = namedList.flatMap(({ name }) =>
		name === undefined || storedSet.has(name) ? [] : [name],
	);
	const entryByKey = isMatched
		? await readTaskList(
				url,
				{ id: project.id, status: project.state.status },
				{ comingList },
			)
		: new Map<string, TaskEntry>();
	const itemList = matchList.map(({ named, key }) => ({
		...named,
		isStored: named.name !== undefined && storedSet.has(named.name),
		entry: key === undefined ? undefined : entryByKey.get(key),
	}));
	const soundByName = await readSoundList(url, project.id);
	return { itemList, soundByName };
};

const addOrdered = (item: Item, walk: Walk) => {
	if (walk.seenSet.has(item)) return;
	walk.seenSet.add(item);
	const nameList = item.entry ? [] : (item.draft?.dependencies ?? []);
	for (const name of nameList) {
		const dependency = walk.newByName.get(name);
		if (dependency) addOrdered(dependency, walk);
	}
	walk.orderedSet.add(item);
};

const listOrdered = (itemList: Item[]): Item[] => {
	const newByName = new Map(
		itemList
			.toReversed()
			.flatMap((item) =>
				item.draft && !item.entry ? [[item.draft.name, item] as const] : [],
			),
	);
	const walk = {
		newByName,
		seenSet: new Set<Item>(),
		orderedSet: new Set<Item>(),
	};
	for (const item of itemList) addOrdered(item, walk);
	return [...walk.orderedSet];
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
		const { bindings } = project.state;
		const resolved = resolveBinding(draft, { bindings, path: item.path });
		return [{ ...resolved, item, draft, id }];
	});
};

const findTarget = (
	{ bindings }: TaskRecord,
	project: Project,
): Target | undefined => {
	const { name, ref_target } = bindings.repository;
	const bound = project.state.bindings.repository.find(
		(binding) => binding.name === name,
	);
	return bound && { repository: bound.repository, branch: ref_target };
};

const mapNode = (
	freshList: Fresh[],
	{ itemList, soundByName, project }: Graph,
): Map<string, TaskNode> =>
	new Map<string, TaskNode>([
		...itemList.flatMap(({ name }) =>
			name === undefined
				? []
				: [[name, { dependencies: [] as string[] }] as const],
		),
		...freshList
			.filter(({ item }) => !item.isRepeated)
			.map(({ draft, target }) => {
				const { name, dependencies } = draft;
				return [name, { dependencies, target }] as const;
			}),
		...[...soundByName].map(([name, { record, state }]) => {
			const { dependencies } = record;
			const target = findTarget(record, project);
			return [name, { dependencies, status: state.status, target }] as const;
		}),
	]);

const renderTask = (
	{ item, draft, id, target }: Fresh,
	project: Project,
): Planned => {
	if (target === undefined) return { failureList: [], rendered: undefined };
	return renderChecked(item.path, {
		...resolveTarget(draft, target.branch),
		id,
		project_id: project.id,
	});
};

const planTaskList = async (
	freshList: Fresh[],
	{ url, project, nodeByName }: Planning,
): Promise<Plan[] | Refusal> => {
	const requestList = freshList.map(({ item, draft, target }) => ({
		file: item.path,
		name: draft.name,
		isTaken: item.isRepeated || item.isStored,
		dependencies: draft.dependencies,
		target,
	}));
	const verified = await verifyTaskList(url, requestList, { nodeByName });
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
	const made = transition(null, {
		command: "create",
		worker_id: worker,
		available_at: z.parse(timeSchema.optional(), availableAt),
	});
	return stateSchema.parse(made !== refused && made.state);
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
	{ url, project, request, soundByName }: Storing,
): Promise<Task | undefined> => {
	const state = createState(request);
	const isWritten = await writeTask(open(url), {
		key: `${project.id}/${record.id}`,
		state: `${JSON.stringify(state, null, 2)}\n`,
		record: text,
	}).catch(() => false);
	if (!isWritten) return undefined;
	const dependencyList = record.dependencies.map((name) => ({
		name,
		status: soundByName.get(name)?.state.status ?? "pending",
	}));
	const waiting = listWaiting(state, {
		project_status: project.state.status,
		dependencyList,
		now: Date.now(),
	});
	const criterion = Object.fromEntries(record.criterion);
	return { ...record, criterion, state, waiting };
};

const storeTaskList = async (
	itemList: Item[],
	storing: Storing,
): Promise<Created | Rejection> => {
	const { url, project, soundByName } = storing;
	const orderedList = listOrdered(itemList);
	const freshList = listFresh(orderedList, project);
	const nodeByName = mapNode(freshList, { itemList, soundByName, project });
	const planning = { url, project, nodeByName };
	const planList = await planTaskList(freshList, planning).catch(() =>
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
	for (const item of orderedList) {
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
	const readList = await Promise.all(checkedRequest.fileList.map(readGiven));
	const namedList = markRepeated(readList.map(dropFaulty));
	if (namedList.every(({ draft }) => draft === undefined)) {
		return { failureList: namedList.flatMap(listFormFailure) };
	}
	const found = await getProject(checkedUrl, checkedRequest.project);
	if ("failure" in found) return reject(found);
	const holding = { url: checkedUrl, project: found.project };
	const matched = await matchStored(namedList, holding).catch(() =>
		refuseConnection(checkedUrl),
	);
	if ("failure" in matched) return reject(matched);
	const { itemList, soundByName } = matched;
	const broken = itemList
		.map(({ entry }) => entry)
		.find((entry) => entry !== undefined && "failure" in entry);
	if (broken !== undefined && "failure" in broken) return reject(broken);
	const storing = { ...holding, request: checkedRequest, soundByName };
	return storeTaskList(itemList, storing);
};
