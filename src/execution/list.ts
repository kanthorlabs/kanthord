import { z } from "zod";
import { refuseConnection } from "../connection.ts";
import type { Refusal } from "../error.ts";
import { open } from "../store/open.ts";
import { notFound } from "../store/store.ts";
import { getTask } from "../task/get.ts";
import { taskArgumentSchema } from "../task/record.ts";
import { type ExecutionEntry, readExecution } from "./read.ts";

const urlSchema = z.string().min(1);

type Listed = { entryList: ExecutionEntry[] };

const readTaskExecution = async (
	url: string,
	parent: string,
): Promise<Listed> => {
	const keyList = await open(url).list({ kind: "execution", parent });
	const readList = await Promise.all(
		keyList.map((key) => readExecution(url, key)),
	);
	return { entryList: readList.filter((read) => read !== notFound) };
};

export const listExecution = async (
	url: string,
	task: string,
): Promise<Listed | Refusal> => {
	const checkedUrl = z.parse(urlSchema, url);
	const checkedTask = z.parse(taskArgumentSchema, task);
	const found = await getTask(checkedUrl, checkedTask);
	if ("failure" in found) return found;
	const { id, project_id } = found.task;
	return readTaskExecution(checkedUrl, `${project_id}/${id}`).catch(() =>
		refuseConnection(checkedUrl),
	);
};
