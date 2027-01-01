import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { projectName } from "./support/bind.ts";
import {
	blockTask,
	locateExecution,
	mustRunExecution,
	readExecutionFile,
	runExecution,
} from "./support/execution.ts";
import { removePath } from "./support/file.ts";
import { readLineList, writeText } from "./support/home.ts";
import { readRefusal } from "./support/remote.ts";
import {
	changeFile,
	createTaskHome,
	locateTask,
	mustCreateTask,
} from "./support/task.ts";

type Home = Awaited<ReturnType<typeof createTaskHome>>;

type Expected = {
	task: string;
	execution: string;
	file: string;
	property?: string;
};

const otherTaskId = "task_01a2a0a9-8db5-7000-8000-000000000002";

const create = async (home: Home) => {
	const { id } = await mustCreateTask(home.path, {
		name: "reset-table",
		project: projectName,
	});
	return { id, folder: locateTask(home, id) };
};

type Located = { id: string; name: string };

const locateFile = (folder: string, { id, name }: Located) =>
	join(locateExecution(folder, id), name);

const assertBroken = async (
	home: Home,
	{ task, execution, file, property }: Expected,
) => {
	const reason = property === undefined ? "unreadable" : "invalid";
	const code = `error.execution.record.${reason}`;
	const detail: Record<string, string> = { file };
	if (property !== undefined) detail.property = property;

	const output = await mustRunExecution(home.path, ["list", "--task", task]);
	const line = readLineList(output).find(
		(entry) => entry.error?.detail.file === file,
	);
	assert.deepEqual(Object.keys(line ?? {}), ["error"], output);
	assert.deepEqual(Object.keys(line.error), ["code", "message", "detail"]);
	assert.equal(line.error.code, code, output);
	assert.deepEqual(line.error.detail, detail, output);
	const shown = await runExecution(home.path, [
		"get",
		execution,
		"--task",
		task,
	]);
	readRefusal(shown, { code, detail, status: 1 });
};

test("lists each broken execution as one line next to a valid one", async () => {
	await using home = await createTaskHome();
	const task = await create(home);
	const extra = await blockTask(home.path, task.id);
	const noted = await blockTask(home.path, task.id);
	const foreign = await blockTask(home.path, task.id);
	const valid = await blockTask(home.path, task.id);
	await changeFile(locateFile(task.folder, { id: extra, name: "state.json" }), {
		from: "{",
		to: '{ "colour": 1,',
	});
	const record = await readExecutionFile(task.folder, {
		id: noted,
		name: "record.md",
	});
	await writeText(
		locateFile(task.folder, { id: noted, name: "record.md" }),
		`${record}Notes\n`,
	);
	await changeFile(
		locateFile(task.folder, { id: foreign, name: "record.md" }),
		{
			from: task.id,
			to: otherTaskId,
		},
	);
	const caseList = [
		{ execution: extra, name: "state.json", property: "colour" },
		{ execution: noted, name: "record.md" },
		{ execution: foreign, name: "record.md", property: "task_id" },
	];

	const output = await mustRunExecution(home.path, ["list", "--task", task.id]);

	const lineList = readLineList(output);
	assert.equal(lineList.length, 4, output);
	assert.equal(lineList[3].id, valid, output);
	for (const [index, { execution, name, property }] of caseList.entries()) {
		const file = locateFile(task.folder, { id: execution, name });
		assert.equal(lineList[index].error.detail.file, file, output);
		await assertBroken(home, { task: task.id, execution, file, property });
	}
});

test("edge: cannot read a state that is missing or is no JSON object", async () => {
	await using home = await createTaskHome();
	const task = await create(home);
	const execution = await blockTask(home.path, task.id);
	const file = locateFile(task.folder, { id: execution, name: "state.json" });
	const expected = { task: task.id, execution, file };

	for (const text of ["{", "[]\n"]) {
		await writeText(file, text);

		await assertBroken(home, expected);
	}
	await removePath(file);
	await assertBroken(home, expected);
});

test("edge: refuses a record whose id is not the name of its folder", async () => {
	await using home = await createTaskHome();
	const task = await create(home);
	const execution = await blockTask(home.path, task.id);
	const file = locateFile(task.folder, { id: execution, name: "record.md" });
	await changeFile(file, {
		from: execution,
		to: "execution_01a2a0a9-8db5-7000-8000-000000000003",
	});

	await assertBroken(home, { task: task.id, execution, file, property: "id" });
});
