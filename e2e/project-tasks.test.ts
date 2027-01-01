import assert from "node:assert/strict";
import { test } from "node:test";
import { mustBind, projectName } from "./support/bind.ts";
import { readLineList, runAtHome } from "./support/home.ts";
import {
	createProject,
	projectText,
	writeProjectFile,
} from "./support/project.ts";
import { showProject, showProjectList } from "./support/project-store.ts";
import {
	createTaskHome,
	createTaskList,
	mustCreateTask,
	secondProjectName,
	writeDependent,
} from "./support/task.ts";

const mustPrint = (result: Awaited<ReturnType<typeof showProject>>) => {
	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stderr, "");
	return result.stdout;
};

const createSecond = async (home: string) => {
	const text = projectText.replace(projectName, secondProjectName);
	const file = await writeProjectFile(home, text);
	return JSON.parse(mustPrint(await createProject(home, file)));
};

const createThree = async (home: string) => {
	const table = await mustCreateTask(home, {
		name: "reset-table",
		project: projectName,
	});
	const mail = await mustCreateTask(home, {
		name: "reset-mail",
		project: projectName,
	});
	const file = await writeDependent(home, {
		name: "reset-endpoint",
		dependencyList: ["reset-table", "reset-mail"],
	});
	const created = await createTaskList(home, [file]);
	assert.equal(created.status, 0, created.stderr);
	const endpoint = JSON.parse(created.stdout);
	return [
		{ id: table.id, name: table.name, status: "pending", dependencies: [] },
		{ id: mail.id, name: mail.name, status: "pending", dependencies: [] },
		{
			id: endpoint.id,
			name: "reset-endpoint",
			status: "pending",
			dependencies: ["reset-table", "reset-mail"],
		},
	];
};

test("prints the tasks of a project, sorted by id", async () => {
	await using home = await createTaskHome();
	const second = await createSecond(home.path);
	const taskList = await createThree(home.path);
	const sortedList = taskList.toSorted((one, other) =>
		one.id < other.id ? -1 : 1,
	);

	const shown = mustPrint(await showProject(home.path, projectName));
	const listed = mustPrint(await showProjectList(home.path));
	const empty = mustPrint(await showProject(home.path, secondProjectName));

	const project = JSON.parse(shown);
	assert.equal(Object.keys(project).at(-1), "tasks", shown);
	assert.equal(JSON.stringify(project.tasks), JSON.stringify(sortedList));
	const [first, other, ...restList] = readLineList(listed);
	assert.deepEqual(restList, []);
	assert.deepEqual(first, project);
	assert.deepEqual(other, { ...second, tasks: [] });
	assert.deepEqual(JSON.parse(empty).tasks, []);
});

test("edge: prints an empty list in project create and in project bind", async () => {
	await using home = await createTaskHome();
	await createThree(home.path);

	const created = await createSecond(home.path);
	const bound = await mustBind(home.path, [
		secondProjectName,
		"repository",
		"api",
		"local/api",
		"--ref-base",
		"main",
	]);
	const model = await mustBind(home.path, [
		secondProjectName,
		"llm",
		"luna",
		"scripted/happy-path:high",
	]);

	for (const project of [created, bound, model]) {
		assert.deepEqual(project.tasks, []);
	}
});

test("edge: prints the tasks in project bind", async () => {
	await using home = await createTaskHome();
	const taskList = await createThree(home.path);

	const bound = await mustBind(home.path, [
		projectName,
		"llm",
		"luna",
		"scripted/happy-path:low",
	]);

	assert.deepEqual(bound.tasks, taskList);
});

test("edge: prints text for a person without --json", async () => {
	await using home = await createTaskHome();
	await createThree(home.path);

	const result = await runAtHome(home.path, ["project", "get", projectName]);

	assert.equal(result.status, 0, result.stderr);
	for (const name of ["reset-table", "reset-mail", "reset-endpoint"]) {
		assert.ok(result.stdout.includes(name), result.stdout);
	}
});
