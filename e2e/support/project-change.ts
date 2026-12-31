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

type Home = ReturnType<typeof createTaskHome>;

type Listed = { name: string; status: string };

type Shown = { tasks: Listed[] };

type Source = { file: string; optionList: string[] };

const yearTime = 365 * 24 * 60 * 60 * 1000;

export const changeProject = (home: string, action: "start" | "stop") =>
	runAtHome(home, ["--json", "project", action, projectName]);

export const mustChangeProject = (home: string, action: "start" | "stop") => {
	const result = changeProject(home, action);
	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stderr, "");
	return JSON.parse(result.stdout);
};

export const readStatus = (project: Shown) =>
	Object.fromEntries(project.tasks.map(({ name, status }) => [name, status]));

export const readTaskState = (home: Home, id: string) =>
	JSON.parse(readTaskFile(locateTask(home, id), "state.json"));

export const createFirst = (home: string, name: string) =>
	mustCreateTask(home, { name, project: projectName }).id;

const createFrom = (home: string, { file, optionList }: Source) => {
	const result = createTaskList(home, [file], { optionList });
	assert.equal(result.status, 0, result.stderr);
	const id: string = JSON.parse(result.stdout).id;
	return id;
};

export const createDependent = (home: string) => {
	const file = writeDependent(home, {
		name: "reset-endpoint",
		dependencyList: ["reset-table"],
	});
	return createFrom(home, { file, optionList: [] });
};

export const createAhead = (home: string) => {
	const time = new Date(Date.now() + yearTime).toISOString();
	const file = writeNamedFile(home, "reset-report");
	return createFrom(home, { file, optionList: ["--available-at", time] });
};
