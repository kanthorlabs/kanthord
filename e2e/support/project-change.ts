import assert from "node:assert/strict";
import { z } from "zod";
import { projectName } from "./bind.ts";
import { runAtHome } from "./home.ts";
import { placeSchema, textSchema } from "./schema.ts";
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

const actionSchema = z.enum(["start", "stop"]);

const shownSchema = z.object({
	tasks: z.array(z.object({ name: textSchema, status: textSchema })),
});

export const changeProject = (home: string, action: "start" | "stop") => {
	const checkedHome = z.parse(textSchema, home);
	const checkedAction = z.parse(actionSchema, action);
	return runAtHome(checkedHome, [
		"--json",
		"project",
		checkedAction,
		projectName,
	]);
};

export const mustChangeProject = async (
	home: string,
	action: "start" | "stop",
) => {
	const checkedHome = z.parse(textSchema, home);
	const checkedAction = z.parse(actionSchema, action);
	const result = await changeProject(checkedHome, checkedAction);
	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stderr, "");
	return JSON.parse(result.stdout);
};

export const readStatus = (project: Shown) => {
	const checkedProject = z.parse(shownSchema, project);
	return Object.fromEntries(
		checkedProject.tasks.map(({ name, status }) => [name, status]),
	);
};

export const readTaskState = async (home: Home, id: string) => {
	const checkedHome = z.parse(placeSchema, home);
	const checkedId = z.parse(textSchema, id);
	const folder = locateTask(checkedHome, checkedId);
	return JSON.parse(await readTaskFile(folder, "state.json"));
};

export const createFirst = async (home: string, name: string) => {
	const checkedHome = z.parse(textSchema, home);
	const checkedName = z.parse(textSchema, name);
	const task = await mustCreateTask(checkedHome, {
		name: checkedName,
		project: projectName,
	});
	return task.id;
};

const createFrom = async (home: string, { file, optionList }: Source) => {
	const result = await createTaskList(home, [file], { optionList });
	assert.equal(result.status, 0, result.stderr);
	const id: string = JSON.parse(result.stdout).id;
	return id;
};

export const createDependent = async (home: string) => {
	const checkedHome = z.parse(textSchema, home);
	const file = await writeDependent(checkedHome, {
		name: "reset-endpoint",
		dependencyList: ["reset-table"],
	});
	return createFrom(checkedHome, { file, optionList: [] });
};

export const createAhead = async (home: string) => {
	const checkedHome = z.parse(textSchema, home);
	const time = new Date(Date.now() + yearTime).toISOString();
	const file = await writeNamedFile(checkedHome, "reset-report");
	return createFrom(checkedHome, {
		file,
		optionList: ["--available-at", time],
	});
};
