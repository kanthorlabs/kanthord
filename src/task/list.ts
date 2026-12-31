import { z } from "zod";
import { refuseConnection } from "../connection.ts";
import type { Refusal } from "../error.ts";
import { getProject } from "../project/get.ts";
import { readProject } from "../project/read.ts";
import { type ProjectEntry, projectArgumentSchema } from "../project/record.ts";
import { open } from "../store/open.ts";
import { notFound } from "../store/store.ts";
import { readTaskList, type TaskEntry } from "./read.ts";

const urlSchema = z.string().min(1);

const requestSchema = z.strictObject({
	project: projectArgumentSchema.optional(),
	status: z.string().optional(),
});

type Request = z.infer<typeof requestSchema>;

type Listed = { entryList: TaskEntry[] };

const readProjectTask = async (
	url: string,
	found: ProjectEntry,
): Promise<TaskEntry[]> => {
	if ("failure" in found) return [found];
	const { id, state } = found.project;
	const entryByKey = await readTaskList(url, { id, status: state.status });
	return [...entryByKey.values()];
};

const readStore = async (url: string): Promise<Listed> => {
	const keyList = await open(url).list({ kind: "project" });
	const readList = await Promise.all(
		keyList.map((key) => readProject(url, key)),
	);
	const entryListList = await Promise.all(
		readList
			.filter((found) => found !== notFound)
			.map((found) => readProjectTask(url, found)),
	);
	return { entryList: entryListList.flat() };
};

const readOne = async (
	url: string,
	project: string,
): Promise<Listed | Refusal> => {
	const found = await getProject(url, project);
	if ("failure" in found) return found;
	return { entryList: await readProjectTask(url, found) };
};

const hasStatus = (entry: TaskEntry, status: string | undefined) =>
	status === undefined ||
	"failure" in entry ||
	entry.task.state.status === status;

export const listTask = async (
	url: string,
	request: Request,
): Promise<Listed | Refusal> => {
	const checkedUrl = z.parse(urlSchema, url);
	const checkedRequest = z.parse(requestSchema, request);
	const { project, status } = checkedRequest;
	const read =
		project === undefined
			? readStore(checkedUrl)
			: readOne(checkedUrl, project);
	const listed = await read.catch(() => refuseConnection(checkedUrl));
	if ("failure" in listed) return listed;
	return {
		entryList: listed.entryList.filter((entry) => hasStatus(entry, status)),
	};
};
