import { z } from "zod";
import { refuseConnection } from "../connection.ts";
import { moveTask } from "../task/change.ts";
import { readTaskList, type Task } from "../task/read.ts";
import { getProject } from "./get.ts";
import { type ProjectEntry, projectArgumentSchema } from "./record.ts";
import { writeState } from "./write.ts";

const urlSchema = z.string().min(1);

const requestSchema = z.strictObject({
	project: projectArgumentSchema,
	command: z.enum(["start", "stop"]),
});

type Request = z.infer<typeof requestSchema>;

const statusByCommand = { start: "started", stop: "stopped" } as const;

const listDependency = (taskList: Task[]) => {
	const statusByName = new Map(
		taskList.map(({ name, state }) => [name, state.status]),
	);
	return taskList.map(({ id, project_id, dependencies }) => ({
		id,
		project_id,
		dependencyList: dependencies.flatMap((name) => {
			const status = statusByName.get(name);
			return status === undefined ? [] : [{ name, status }];
		}),
	}));
};

export const changeProject = async (
	url: string,
	request: Request,
): Promise<ProjectEntry> => {
	const checkedUrl = z.parse(urlSchema, url);
	const checkedRequest = z.parse(requestSchema, request);
	const { project, command } = checkedRequest;
	const found = await getProject(checkedUrl, project);
	if ("failure" in found) return found;
	const { id, state } = found.project;
	const holder = { id, status: state.status };
	const entryByKey = await readTaskList(checkedUrl, holder).catch(
		() => undefined,
	);
	if (entryByKey === undefined) return refuseConnection(checkedUrl);
	const entryList = [...entryByKey.values()];
	const [broken] = entryList.flatMap((entry) =>
		"failure" in entry ? [entry] : [],
	);
	if (broken !== undefined) return broken;
	const change = { status: statusByCommand[command] };
	const written = await writeState(checkedUrl, { id, change });
	if ("failure" in written) return written;
	const taskList = entryList.flatMap((entry) =>
		"task" in entry ? [entry.task] : [],
	);
	for (const task of listDependency(taskList)) {
		const failed = await moveTask(checkedUrl, { command, ...task });
		if (failed !== undefined) return failed;
	}
	return getProject(checkedUrl, id);
};
