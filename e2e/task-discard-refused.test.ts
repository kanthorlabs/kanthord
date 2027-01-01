import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { projectName } from "./support/bind.ts";
import { runCommand } from "./support/command.ts";
import { readLineList, writeText } from "./support/home.ts";
import { readRefusal } from "./support/remote.ts";
import {
	createTaskHome,
	listTask,
	locateTask,
	mustCreateGraph,
	mustCreateTask,
	readStoreText,
	runTask,
} from "./support/task.ts";

type Home = Awaited<ReturnType<typeof createTaskHome>>;

const commandList = ["discard", "delete"];

const listPair = (taskList: string[]) =>
	commandList.flatMap((command) => taskList.map((task) => [command, task]));

const createOne = (home: Home, name: string) =>
	mustCreateTask(home.path, { name, project: projectName });

const lockTask = async (home: Home, id: string) => {
	const stateFile = join(locateTask(home, id), "state.json");
	await writeText(`${stateFile}.lock`, "other");
	return stateFile;
};

test("refuses to discard and to delete a task that does not exist", async () => {
	await using home = await createTaskHome();
	await createOne(home, "reset-table");
	const before = await readStoreText(home.path);
	const taskList = [
		"task_01a2a0a9-8db5-7000-8000-00000000dead",
		`${projectName}/gone`,
	];

	for (const [command = "", task = ""] of listPair(taskList)) {
		readRefusal(await runTask(home.path, [command, task]), {
			code: "error.store.task.unknown",
			detail: { task },
			status: 1,
		});
	}
	assert.deepEqual(await readStoreText(home.path), before);
});

test("edge: refuses --force with a value and on another command", async () => {
	await using home = await createTaskHome();
	const { id } = await createOne(home, "reset-table");
	const before = await readStoreText(home.path);
	const caseList = [
		["discard", id, "--force=1"],
		["delete", id, "--force=1"],
		["pause", id, "--force"],
	];

	for (const argumentList of caseList) {
		readRefusal(await runTask(home.path, argumentList), {
			code: "error.cli.option.unknown",
			detail: { option: "--force" },
			status: 2,
		});
	}
	assert.deepEqual(await readStoreText(home.path), before);
});

test("edge: shows --force in the help without a value", async () => {
	const result = await runCommand(["--help"]);

	const lineList = result.stdout
		.split("\n")
		.map((line) => line.trim())
		.filter((line) => line.startsWith("--force "));
	assert.equal(lineList.length, 2, result.stdout);
	assert.ok(!lineList.join("").includes("<"), result.stdout);
});

test("edge: refuses to delete a task with a locked state", async () => {
	await using home = await createTaskHome();
	const { id } = await createOne(home, "reset-table");
	const stateFile = await lockTask(home, id);
	const before = await readStoreText(home.path);

	const result = await runTask(home.path, ["delete", id]);

	readRefusal(result, {
		code: "error.store.task.locked",
		detail: { file: stateFile },
		status: 1,
	});
	assert.deepEqual(await readStoreText(home.path), before);
});

test("edge: prints what it removed before a locked task", async () => {
	await using home = await createTaskHome();
	const idByName = await mustCreateGraph(home.path, { a: [], b: ["a"] });
	const id = idByName.get("a") ?? "";
	const stateFile = await lockTask(home, id);

	const result = await runTask(home.path, ["delete", id, "--force"]);

	assert.equal(result.status, 1, result.stderr);
	const nameList = readLineList(result.stdout).map(({ name }) => name);
	assert.deepEqual(nameList, ["b"]);
	const failure = JSON.parse(result.stderr);
	assert.equal(failure.code, "error.store.task.locked");
	assert.deepEqual(failure.detail, { file: stateFile });
	assert.deepEqual(await listTask(home.path, home.id), [id]);
});

test("edge: refuses while another task has a broken state", async () => {
	await using home = await createTaskHome();
	const { id } = await createOne(home, "reset-table");
	const other = await createOne(home, "other-task");
	const stateFile = join(locateTask(home, other.id), "state.json");
	await writeText(stateFile, "{");
	const before = await readStoreText(home.path);

	const argumentList = listPair([id, `${projectName}/reset-table`]);

	for (const pair of argumentList) {
		readRefusal(await runTask(home.path, pair), {
			code: "error.task.record.unreadable",
			detail: { file: stateFile },
			status: 1,
		});
	}
	assert.deepEqual(await readStoreText(home.path), before);
});

test("edge: names the broken task that the task depends on", async () => {
	await using home = await createTaskHome();
	const idByName = await mustCreateGraph(home.path, { a: [], b: ["a"] });
	const stateFile = join(
		locateTask(home, idByName.get("a") ?? ""),
		"state.json",
	);
	await writeText(stateFile, "{");

	const argumentList = listPair([idByName.get("b") ?? "", `${projectName}/b`]);

	for (const pair of argumentList) {
		readRefusal(await runTask(home.path, pair), {
			code: "error.task.record.unreadable",
			detail: { file: stateFile },
			status: 1,
		});
	}
});
