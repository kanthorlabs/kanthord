import { z } from "zod";
import {
	type ChangeRequest,
	changeRequestSchema,
	changeTask,
} from "./change.ts";
import {
	type Changed,
	type DropRequest,
	dropRequestSchema,
	dropTask,
} from "./drop.ts";

const urlSchema = z.string().min(1);

const sourceSchema = z.strictObject({
	command: z.string().optional(),
	task: z.string(),
	valueByFlag: z.record(z.string(), z.string().optional()),
});

type Source = z.infer<typeof sourceSchema>;

export type TaskRequest = ChangeRequest | DropRequest;

const requestSchema = z.union([changeRequestSchema, dropRequestSchema]);

export const readTaskRequest = (source: Source): TaskRequest | undefined => {
	const checkedSource = z.parse(sourceSchema, source);
	const { command, task, valueByFlag } = checkedSource;
	if (command === "task pause") return { task, command: "pause" };
	if (command === "task resume") return { task, command: "resume" };
	if (command === "task block") {
		const note = valueByFlag["--note"] ?? "";
		return { task, command: "block", note };
	}
	if (command === "task unblock") {
		const isFresh = Object.hasOwn(valueByFlag, "--fresh");
		return { task, command: "unblock", isFresh };
	}
	const isForced = Object.hasOwn(valueByFlag, "--force");
	if (command === "task discard") {
		return { task, command: "discard", isForced };
	}
	if (command === "task delete") return { task, command: "delete", isForced };
	return undefined;
};

export const applyTaskRequest = async (
	url: string,
	request: TaskRequest,
): Promise<Changed> => {
	const checkedUrl = z.parse(urlSchema, url);
	const checkedRequest = z.parse(requestSchema, request);
	if ("isForced" in checkedRequest) {
		return dropTask(checkedUrl, checkedRequest);
	}
	const entry = await changeTask(checkedUrl, checkedRequest);
	return "failure" in entry
		? { taskList: [], failure: entry.failure }
		: { taskList: [entry.task] };
};
