import { test } from "node:test";
import { projectName } from "./support/bind.ts";
import { createInstance, readRefusal } from "./support/remote.ts";
import {
	createSecondProject,
	createTaskHome,
	mustCreateTask,
	runTask,
	secondProjectName,
} from "./support/task.ts";

const unknownTaskId = "task_01a2a0a9-8db5-7000-8000-000000000002";

const unknownProjectId = "project_01a2a0a9-8db5-7000-8000-000000000001";

const assertUnknown = async (home: string, task: string) => {
	const result = await runTask(home, ["get", task]);

	readRefusal(result, {
		code: "error.store.task.unknown",
		detail: { task },
		status: 1,
	});
};

test("refuses an id and a name without a task", async () => {
	await using home = await createTaskHome();
	await createSecondProject(home.path);
	await mustCreateTask(home.path, {
		name: "reset-table",
		project: projectName,
	});

	for (const task of [
		unknownTaskId,
		`${projectName}/reset-endpoint`,
		`${home.id}/reset-endpoint`,
		`${secondProjectName}/reset-table`,
	]) {
		await assertUnknown(home.path, task);
	}
});

test("edge: refuses an id in a store without a project", async () => {
	await using home = await createInstance();

	await assertUnknown(home.path, unknownTaskId);
});

test("edge: refuses a name in a project that does not exist", async () => {
	await using home = await createTaskHome();

	for (const project of ["other", unknownProjectId]) {
		const result = await runTask(home.path, ["get", `${project}/reset-table`]);

		readRefusal(result, {
			code: "error.store.project.unknown",
			detail: { project },
			status: 1,
		});
	}
});

test("edge: refuses a missing argument and one with a wrong form", async () => {
	await using home = await createInstance();

	readRefusal(await runTask(home.path, ["get"]), {
		code: "error.cli.argument.missing",
		detail: { argument: "task" },
		status: 2,
	});
	for (const task of [
		"task_nope",
		"api",
		"a/b/c",
		"a/",
		"/b",
		"A_b/reset-table",
		`${projectName}/A_b`,
	]) {
		readRefusal(await runTask(home.path, ["get", task]), {
			code: "error.cli.argument.invalid",
			detail: { argument: "task" },
			status: 2,
		});
	}
});
