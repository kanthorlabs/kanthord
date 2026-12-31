import { readdirSync } from "node:fs";
import { join } from "node:path";
import { readTaskFile } from "./task.ts";

type ExecutionFile = { id: string; name: string };

export const listExecution = (taskFolder: string) =>
	readdirSync(join(taskFolder, "execution")).sort();

export const locateExecution = (taskFolder: string, id: string) =>
	join(taskFolder, "execution", id);

export const readExecutionFile = (
	taskFolder: string,
	{ id, name }: ExecutionFile,
) => readTaskFile(locateExecution(taskFolder, id), name);
