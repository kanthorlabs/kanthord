import assert from "node:assert/strict";
import { projectName } from "./bind.ts";
import { runAtHome } from "./home.ts";
import {
	type createTaskHome,
	createTaskList,
	locateTask,
	mustCreateTask,
	readTaskFile,
	writeDependent,
	writeNamedFile,
} from "./task.ts";

type Home = Awaited<ReturnType<typeof createTaskHome>>;

type Listed = { name: string; status: string };

type Shown = { tasks: Listed[] };

type Source = { file: string; optionList: string[] };

const yearTime = 365 * 24 * 60 * 60 * 1000;

export const changeProject = (home: string, action: "start" | "stop") =>
	runAtHome(home, ["--json", "project", action, projectName]);

export const mustChangeProject = async (
	home: string,
	action: "start" | "stop",
) => {
	const result = await changeProject(home, action);
	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stderr, "");
	return JSON.parse(result.stdout);
};

export const readStatus = (project: Shown) =>
	Object.fromEntries(project.tasks.map(({ name, status }) => [name, status]));

export const readTaskState = async (home: Home, id: string) =>
	JSON.parse(await readTaskFile(locateTask(home, id), "state.json"));

export const createFirst = async (home: string, name: string) => {
	const task = await mustCreateTask(home, { name, project: projectName });
	return task.id;
};

const createFrom = async (home: string, { file, optionList }: Source) => {
	const result = await createTaskList(home, [file], { optionList });
	assert.equal(result.status, 0, result.stderr);
	const id: string = JSON.parse(result.stdout).id;
	return id;
};

export const createDependent = async (home: string) => {
	const file = await writeDependent(home, {
		name: "reset-endpoint",
		dependencyList: ["reset-table"],
	});
	return createFrom(home, { file, optionList: [] });
};

export const createAhead = async (home: string) => {
	const time = new Date(Date.now() + yearTime).toISOString();
	const file = await writeNamedFile(home, "reset-report");
	return createFrom(home, { file, optionList: ["--available-at", time] });
};
