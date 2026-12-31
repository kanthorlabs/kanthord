import { z } from "zod";
import { refuseConnection } from "../connection.ts";
import type { Refusal } from "../error.ts";
import { getProject } from "../project/get.ts";
import { readProject } from "../project/read.ts";
import { open } from "../store/open.ts";
import { notFound } from "../store/store.ts";
import { readTaskList, type TaskEntry } from "./read.ts";
import { taskArgumentSchema, taskIdSchema } from "./record.ts";

const urlSchema = z.string().min(1);

const findById = async (url: string, id: string) => {
	const store = open(url);
	const projectKeyList = await store.list({ kind: "project" });
	const keyListList = await Promise.all(
		projectKeyList.map((parent) => store.list({ kind: "task", parent })),
	);
	const key = keyListList.flat().find((taskKey) => taskKey.endsWith(`/${id}`));
	if (key === undefined) return notFound;
	const [projectKey = ""] = key.split("/");
	const found = await readProject(url, projectKey);
	if (found === notFound) return notFound;
	if ("failure" in found) return found;
	const { state } = found.project;
	const entryByKey = await readTaskList(url, {
		id: found.project.id,
		status: state.status,
	});
	return entryByKey.get(key) ?? notFound;
};

const findByName = async (url: string, path: string) => {
	const [project = "", name = ""] = path.split("/");
	const found = await getProject(url, project);
	if ("failure" in found) return found;
	const { id, state } = found.project;
	const entryByKey = await readTaskList(url, { id, status: state.status });
	const named = [...entryByKey.values()].find(
		(entry) => "task" in entry && entry.task.name === name,
	);
	return named ?? notFound;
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
	const isId = taskIdSchema.safeParse(checkedTask).success;
	const find = isId ? findById : findByName;
	const found = await find(checkedUrl, checkedTask).catch(() =>
		refuseConnection(checkedUrl),
	);
	return found === notFound ? refuseUnknown(checkedTask) : found;
};
