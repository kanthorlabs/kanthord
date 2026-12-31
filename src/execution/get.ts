import { z } from "zod";
import { refuseConnection } from "../connection.ts";
import { notFound } from "../store/store.ts";
import { getTask } from "../task/get.ts";
import { taskArgumentSchema } from "../task/record.ts";
import { type ExecutionEntry, readExecution } from "./read.ts";
import { executionIdSchema } from "./record.ts";
import { refuseUnknown } from "./refusal.ts";

const urlSchema = z.string().min(1);

const requestSchema = z.strictObject({
	task: taskArgumentSchema,
	execution: executionIdSchema,
});

type Request = z.infer<typeof requestSchema>;

export const getExecution = async (
	url: string,
	request: Request,
): Promise<ExecutionEntry> => {
	const checkedUrl = z.parse(urlSchema, url);
	const checkedRequest = z.parse(requestSchema, request);
	const { task, execution } = checkedRequest;
	const found = await getTask(checkedUrl, task);
	if ("failure" in found) return found;
	const { id, project_id } = found.task;
	const key = `${project_id}/${id}/${execution}`;
	const read = await readExecution(checkedUrl, key).catch(() =>
		refuseConnection(checkedUrl),
	);
	return read === notFound ? refuseUnknown(execution) : read;
};
