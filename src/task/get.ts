import { z } from "zod";
import { refuseConnection } from "../connection.ts";
import type { Refusal } from "../error.ts";
import { getProject } from "../project/get.ts";
import { readProject } from "../project/read.ts";
import { open } from "../store/open.ts";
import { notFound } from "../store/store.ts";
import { type Holder, readTaskList, type TaskEntry } from "./read.ts";
import { taskArgumentSchema, taskIdSchema } from "./record.ts";

const urlSchema = z.string().min(1);

const findProjectById = async (url: string, id: string) => {
	const store = open(url);
	const projectKeyList = await store.list({ kind: "project" });
	const keyListList = await Promise.all(
		projectKeyList.map((parent) => store.list({ kind: "task", parent })),
	);
	const key = keyListList.flat().find((taskKey) => taskKey.endsWith(`/${id}`));
	if (key === undefined) return notFound;
	const [projectKey = ""] = key.split("/");
	return readProject(url, projectKey);
};

const findProjectByName = async (url: string, path: string) => {
	const [project = ""] = path.split("/");
	return getProject(url, project);
};

export const findHolder = async (
	url: string,
	task: string,
): Promise<Holder | Refusal | typeof notFound> => {
	const checkedUrl = z.parse(urlSchema, url);
	const checkedTask = z.parse(taskArgumentSchema, task);
	const isId = taskIdSchema.safeParse(checkedTask).success;
	const find = isId ? findProjectById : findProjectByName;
	const found = await find(checkedUrl, checkedTask);
	if (found === notFound || "failure" in found) return found;
	const { id, state } = found.project;
	return { id, status: state.status };
};

const findEntry = async (url: string, task: string) => {
	const holder = await findHolder(url, task);
	if (holder === notFound || "failure" in holder) return holder;
	const entryByKey = await readTaskList(url, holder);
	const [, name] = task.split("/");
	const named = [...entryByKey].find(
		([key, entry]) =>
			key.endsWith(`/${task}`) || ("task" in entry && entry.task.name === name),
	);
	return named?.[1] ?? notFound;
};

export const refuseUnknown = (task: string): Refusal => {
	const checkedTask = z.parse(taskArgumentSchema, task);
	return {
		failure: {
			code: "error.store.task.unknown",
			message: "The store has no such task.",
			detail: { task: checkedTask },
		},
	};
};

export const getTask = async (
	url: string,
	task: string,
): Promise<TaskEntry> => {
	const checkedUrl = z.parse(urlSchema, url);
	const checkedTask = z.parse(taskArgumentSchema, task);
	const found = await findEntry(checkedUrl, checkedTask).catch(() =>
		refuseConnection(checkedUrl),
	);
	return found === notFound ? refuseUnknown(checkedTask) : found;
};
