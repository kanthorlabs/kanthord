import { join } from "node:path";
import { test } from "node:test";
import { projectName } from "./support/bind.ts";
import { blockTask, runExecution } from "./support/execution.ts";
import { writeText } from "./support/home.ts";
import { readRefusal } from "./support/remote.ts";
import { createTaskHome, locateTask, mustCreateTask } from "./support/task.ts";

const unknownExecutionId = "execution_01a2a0a9-8db5-7000-8000-000000000003";

const unknownTaskId = "task_01a2a0a9-8db5-7000-8000-000000000002";

const create = async (home: string, name: string) =>
	(await mustCreateTask(home, { name, project: projectName })).id;

test("refuses an execution that the task does not have and a task that does not exist", async () => {
	await using home = await createTaskHome();
	const task = await create(home.path, "reset-table");
	const other = await create(home.path, "reset-endpoint");
	const foreign = await blockTask(home.path, other);

	for (const execution of [unknownExecutionId, foreign]) {
		const result = await runExecution(home.path, [
			"get",
			execution,
			"--task",
			task,
		]);

		readRefusal(result, {
			code: "error.store.execution.unknown",
			detail: { execution },
			status: 1,
		});
	}
	for (const argumentList of [["list"], ["get", foreign]]) {
		const result = await runExecution(home.path, [
			...argumentList,
			"--task",
			unknownTaskId,
		]);

		readRefusal(result, {
			code: "error.store.task.unknown",
			detail: { task: unknownTaskId },
			status: 1,
		});
		readRefusal(await runExecution(home.path, argumentList), {
			code: "error.cli.option.missing",
			detail: { option: "--task" },
			status: 2,
		});
	}
	const result = await runExecution(home.path, [
		"get",
		"execution_nope",
		"--task",
		task,
	]);
	readRefusal(result, {
		code: "error.cli.argument.invalid",
		detail: { argument: "execution" },
		status: 2,
	});
});

test("edge: refuses a task with a wrong form", async () => {
	await using home = await createTaskHome();

	for (const argumentList of [["list"], ["get", unknownExecutionId]]) {
		const result = await runExecution(home.path, [
			...argumentList,
			"--task",
			"task_nope",
		]);

		readRefusal(result, {
			code: "error.cli.option.invalid",
			detail: { option: "--task" },
			status: 2,
		});
	}
});

test("edge: ends with the error of a broken task", async () => {
	await using home = await createTaskHome();
	const task = await create(home.path, "reset-table");
	const execution = await blockTask(home.path, task);
	const file = join(locateTask(home, task), "state.json");
	await writeText(file, "{");

	for (const argumentList of [["list"], ["get", execution]]) {
		const result = await runExecution(home.path, [
			...argumentList,
			"--task",
			task,
		]);

		readRefusal(result, {
			code: "error.task.record.unreadable",
			detail: { file },
			status: 1,
		});
	}
});
