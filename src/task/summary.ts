import { z } from "zod";
import { refuseConnection } from "../connection.ts";
import type { Refusal } from "../error.ts";
import { type Holder, holderSchema, readTaskList } from "./read.ts";
import type { TaskRecord, TaskState } from "./record.ts";

const urlSchema = z.string().min(1);

const holderListSchema = z.array(holderSchema);

type Summary = {
	id: TaskRecord["id"];
	name: TaskRecord["name"];
	status: TaskState["status"];
	dependencies: TaskRecord["dependencies"];
};

export type SummaryEntry = Summary | Refusal;

type Summarized = { summaryListById: Map<string, SummaryEntry[]> };

const summarizeProject = async (
	url: string,
	holder: Holder,
): Promise<SummaryEntry[]> => {
	const entryByKey = await readTaskList(url, holder, {
		comingList: [],
		isThrowKept: true,
	});
	return [...entryByKey.values()].map((entry) => {
		if ("failure" in entry) return entry;
		const { id, name, state, dependencies } = entry.task;
		return { id, name, status: state.status, dependencies };
	});
};

const readStore = async (
	url: string,
	holderList: Holder[],
): Promise<Summarized> => {
	const pairList = await Promise.all(
		holderList.map(
			async (holder) =>
				[holder.id, await summarizeProject(url, holder)] as const,
		),
	);
	return { summaryListById: new Map(pairList) };
};

export const summarizeTaskList = async (
	url: string,
	holderList: Holder[],
): Promise<Summarized | Refusal> => {
	const checkedUrl = z.parse(urlSchema, url);
	const checkedList = z.parse(holderListSchema, holderList);
	return readStore(checkedUrl, checkedList).catch(() =>
		refuseConnection(checkedUrl),
	);
};
