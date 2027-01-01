import assert from "node:assert/strict";
import { test } from "node:test";
import { projectName } from "./support/bind.ts";
import {
	locateExecution,
	mustRunExecution,
	readExecutionFile,
} from "./support/execution.ts";
import { makeFolder } from "./support/file.ts";
import { readLineList, runAtHome } from "./support/home.ts";
import {
	createTaskHome,
	locateTask,
	mustCreateTask,
	mustRunTask,
} from "./support/task.ts";

type Home = Awaited<ReturnType<typeof createTaskHome>>;

const create = async (home: Home, name: string) => {
	const { id } = await mustCreateTask(home.path, {
		name,
		project: projectName,
	});
	return { id, name, folder: locateTask(home, id) };
};

type Blocked = { task: string; note: string };

const block = async (home: Home, { task, note }: Blocked): Promise<string> => {
	const output = await mustRunTask(home.path, ["block", task, "--note", note]);
	return JSON.parse(output).state.execution_id;
};

test("lists the executions of a task and shows one", async () => {
	await using home = await createTaskHome();
	const task = await create(home, "reset-table");
	const other = await create(home, "reset-endpoint");
	const first = await block(home, { task: task.id, note: "first note" });
	await mustRunTask(home.path, ["unblock", task.id]);
	const second = await block(home, { task: task.id, note: "second note" });

	const output = await mustRunExecution(home.path, ["list", "--task", task.id]);
	const shown = await mustRunExecution(home.path, [
		"get",
		second,
		"--task",
		task.id,
	]);
	const empty = await mustRunExecution(home.path, ["list", "--task", other.id]);

	const expectedList = await Promise.all(
		[first, second].map(async (id) => ({
			id,
			task_id: task.id,
			worker_id: null,
			state: JSON.parse(
				await readExecutionFile(task.folder, { id, name: "state.json" }),
			),
		})),
	);
	assert.ok(first < second, `${first} ${second}`);
	const lineList = readLineList(output);
	assert.deepEqual(lineList, expectedList);
	assert.deepEqual(
		lineList.map(({ state }) => state.error.detail.note),
		["first note", "second note"],
	);
	assert.equal(shown, `${JSON.stringify(expectedList[1])}\n`);
	assert.equal(empty, "");
});

test("edge: takes the task by its name", async () => {
	await using home = await createTaskHome();
	const task = await create(home, "reset-table");
	const id = await block(home, { task: task.id, note: "wait" });

	for (const project of [projectName, home.id]) {
		const given = `${project}/${task.name}`;

		const output = await mustRunExecution(home.path, ["list", "--task", given]);
		const shown = await mustRunExecution(home.path, [
			"get",
			id,
			"--task",
			given,
		]);

		assert.equal(shown, output);
		assert.equal(JSON.parse(output).id, id);
	}
});

test("edge: does not list a folder without a record", async () => {
	await using home = await createTaskHome();
	const task = await create(home, "reset-table");
	const bare = "execution_01a2a0a9-8db5-7000-8000-000000000003";
	await makeFolder(locateExecution(task.folder, bare));

	const output = await mustRunExecution(home.path, ["list", "--task", task.id]);

	assert.equal(output, "");
});

test("edge: prints text for a person without --json", async () => {
	await using home = await createTaskHome();
	const task = await create(home, "reset-table");
	const id = await block(home, { task: task.id, note: "wait" });

	for (const argumentList of [["list"], ["get", id]]) {
		const result = await runAtHome(home.path, [
			"execution",
			...argumentList,
			"--task",
			task.id,
		]);

		assert.equal(result.status, 0, result.stderr);
		assert.ok(result.stdout.includes(id), result.stdout);
	}
});
