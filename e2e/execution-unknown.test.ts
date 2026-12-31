import { join } from "node:path";
import { test } from "node:test";
import { projectName } from "./support/bind.ts";
import { blockTask, runExecution } from "./support/execution.ts";
import { writeText } from "./support/home.ts";
import { readRefusal } from "./support/remote.ts";
import { createTaskHome, locateTask, mustCreateTask } from "./support/task.ts";

const unknownExecutionId = "execution_01a2a0a9-8db5-7000-8000-000000000003";

const unknownTaskId = "task_01a2a0a9-8db5-7000-8000-000000000002";

const create = (home: string, name: string) =>
	mustCreateTask(home, { name, project: projectName }).id;

test("refuses an execution that the task does not have and a task that does not exist", () => {
	using home = createTaskHome();
	const task = create(home.path, "reset-table");
	const other = create(home.path, "reset-endpoint");
	const foreign = blockTask(home.path, other);

	for (const execution of [unknownExecutionId, foreign]) {
		const result = runExecution(home.path, ["get", execution, "--task", task]);

		readRefusal(result, {
			code: "error.store.execution.unknown",
			detail: { execution },
			status: 1,
		});
	}
	for (const argumentList of [["list"], ["get", foreign]]) {
		const result = runExecution(home.path, [
			...argumentList,
			"--task",
			unknownTaskId,
		]);

		readRefusal(result, {
			code: "error.store.task.unknown",
			detail: { task: unknownTaskId },
			status: 1,
		});
		readRefusal(runExecution(home.path, argumentList), {
			code: "error.cli.option.missing",
			detail: { option: "--task" },
			status: 2,
		});
	}
	const result = runExecution(home.path, [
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

test("edge: refuses a task with a wrong form", () => {
	using home = createTaskHome();

	for (const argumentList of [["list"], ["get", unknownExecutionId]]) {
		const result = runExecution(home.path, [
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

test("edge: ends with the error of a broken task", () => {
	using home = createTaskHome();
	const task = create(home.path, "reset-table");
	const execution = blockTask(home.path, task);
	const file = join(locateTask(home, task), "state.json");
	writeText(file, "{");

	for (const argumentList of [["list"], ["get", execution]]) {
		const result = runExecution(home.path, [...argumentList, "--task", task]);

		readRefusal(result, {
			code: "error.task.record.unreadable",
			detail: { file },
			status: 1,
		});
	}
});
