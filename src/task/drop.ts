import { z } from "zod";
import { refuseConnection } from "../connection.ts";
import type { Failure, Refusal } from "../error.ts";
import { notFound } from "../store/store.ts";
import { changeTask, removeTask } from "./change.ts";
import { findHolder, refuseUnknown } from "./get.ts";
import { readTaskList, type Task, type TaskEntry } from "./read.ts";
import { taskArgumentSchema } from "./record.ts";
import { refuseInUse, refuseStatus } from "./refusal.ts";
import { refused, transition } from "./transition.ts";

const urlSchema = z.string().min(1);

const finishedList = ["completed", "discarded"];

export const dropRequestSchema = z.strictObject({
	task: taskArgumentSchema,
	command: z.enum(["discard", "delete"]),
	isForced: z.boolean(),
});

export type DropRequest = z.infer<typeof dropRequestSchema>;

export type Changed = { taskList: Task[]; failure?: Failure };

type Walk = {
	taskList: Task[];
	seenSet: Set<Task>;
	orderedSet: Set<Task>;
};

type Plan = { changeList: Task[] };

const addOrdered = (task: Task, walk: Walk) => {
	if (walk.seenSet.has(task)) return;
	walk.seenSet.add(task);
	for (const other of walk.taskList) {
		if (other.dependencies.includes(task.name)) addOrdered(other, walk);
	}
	walk.orderedSet.add(task);
};

const listDependent = (named: Task, taskList: Task[]) => {
	const walk = {
		taskList,
		seenSet: new Set<Task>(),
		orderedSet: new Set<Task>(),
	};
	addOrdered(named, walk);
	return [...walk.orderedSet].filter((task) => task !== named);
};

const readProjectTask = async (
	url: string,
	task: string,
): Promise<TaskEntry[] | Refusal> => {
	const holder = await findHolder(url, task);
	if (holder === notFound) return refuseUnknown(task);
	if ("failure" in holder) return holder;
	const params = { comingList: [], isThrowKept: true };
	const entryByKey = await readTaskList(url, holder, params);
	return [...entryByKey.values()];
};

const findDenied = (
	taskList: Task[],
	command: DropRequest["command"],
): Refusal | undefined => {
	const denied = taskList.find(
		({ state }) => transition(state, { command }) === refused,
	);
	if (denied === undefined) return undefined;
	const { status } = denied.state;
	return refuseStatus(denied.id, { command: `task ${command}`, status });
};

const planDrop = async (
	url: string,
	{ task, command, isForced }: DropRequest,
): Promise<Plan | Refusal> => {
	const entryList = await readProjectTask(url, task);
	if ("failure" in entryList) return entryList;
	const broken = entryList.find((entry) => "failure" in entry);
	if (broken !== undefined && "failure" in broken) return broken;
	const taskList = entryList.flatMap((entry) =>
		"task" in entry ? [entry.task] : [],
	);
	const [, name] = task.split("/");
	const named = taskList.find(
		(other) => other.id === task || other.name === name,
	);
	if (named === undefined) return refuseUnknown(task);
	const namedRefusal = findDenied([named], command);
	if (namedRefusal !== undefined) return namedRefusal;
	const blockingList = listDependent(named, taskList).filter(
		({ state }) => command === "delete" || !finishedList.includes(state.status),
	);
	if (!isForced && blockingList.length > 0) {
		const nameList = blockingList.map((other) => other.name).toSorted();
		return refuseInUse(named.id, nameList);
	}
	return (
		findDenied(blockingList, command) ?? {
			changeList: [...blockingList, named],
		}
	);
};

const discard = async (url: string, { id }: Task) =>
	changeTask(url, { task: id, command: "discard" });

const remove = async (url: string, task: Task): Promise<TaskEntry> => {
	const { id: task_id, project_id } = task;
	const removed = await removeTask(url, { project_id, task_id });
	if ("failure" in removed) return removed;
	return { task: removed.task ?? task };
};

export const dropTask = async (
	url: string,
	request: DropRequest,
): Promise<Changed> => {
	const checkedUrl = z.parse(urlSchema, url);
	const checkedRequest = z.parse(dropRequestSchema, request);
	const plan = await planDrop(checkedUrl, checkedRequest).catch(() =>
		refuseConnection(checkedUrl),
	);
	if ("failure" in plan) return { taskList: [], failure: plan.failure };
	const drop = checkedRequest.command === "discard" ? discard : remove;
	const taskList: Task[] = [];
	for (const task of plan.changeList) {
		const entry = await drop(checkedUrl, task);
		if ("failure" in entry) return { taskList, failure: entry.failure };
		taskList.push(entry.task);
	}
	return { taskList };
};
