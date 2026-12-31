import { z } from "zod";
import type { Failure } from "../error.ts";
import {
	projectIdSchema,
	stateSchema as projectStateSchema,
} from "../project/record.ts";
import { readTaskList, type TaskEntry } from "./read.ts";
import type { TaskRecord, TaskState } from "./record.ts";

const urlSchema = z.string().min(1);

const holderSchema = z.strictObject({
	id: projectIdSchema,
	status: projectStateSchema.shape.status,
});

type Holder = z.infer<typeof holderSchema>;

type Summary = {
	id: TaskRecord["id"];
	name: string;
	status: TaskState["status"];
	dependencies: string[];
};

type Broken = { error: Failure };

export type SummaryEntry = Summary | Broken;

const summarize = (entry: TaskEntry): SummaryEntry => {
	if ("failure" in entry) return { error: entry.failure };
	const { id, name, state, dependencies } = entry.task;
	return { id, name, status: state.status, dependencies };
};

export const listSummary = async (
	url: string,
	project: Holder,
): Promise<SummaryEntry[]> => {
	const checkedUrl = z.parse(urlSchema, url);
	const checkedProject = z.parse(holderSchema, project);
	const entryByKey = await readTaskList(checkedUrl, checkedProject);
	return [...entryByKey.values()].map(summarize);
};
