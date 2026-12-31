import assert from "node:assert/strict";
import { test } from "node:test";
import { runCommand } from "./support/command.ts";
import { readRefusal } from "./support/remote.ts";
import {
	createTask,
	createTaskHome,
	locateTask,
	mustRunTask,
	readStoreText,
	readTaskFile,
	runTask,
	taskText,
	writeTaskFile,
} from "./support/task.ts";

type Home = ReturnType<typeof createTaskHome>;

const createBlocked = (home: Home) => {
	const file = writeTaskFile(home.path, taskText);
	const optionList = ["--worker", "homelab"];
	const result = createTask(home.path, file, { optionList });
	assert.equal(result.status, 0, result.stderr);
	const id: string = JSON.parse(result.stdout).id;
	mustRunTask(home.path, ["block", id, "--note", "wait"]);
	return id;
};

const readState = (home: Home, id: string) =>
	JSON.parse(readTaskFile(locateTask(home, id), "state.json"));

test("sets the worker to null with --fresh", () => {
	using home = createTaskHome();
	const id = createBlocked(home);
	const { execution_id } = readState(home, id);

	const unblocked = JSON.parse(
		mustRunTask(home.path, ["unblock", id, "--fresh"]),
	);

	assert.equal(unblocked.state.status, "pending");
	assert.equal(unblocked.state.worker_id, null);
	assert.equal(unblocked.state.execution_id, execution_id);
	assert.deepEqual(readState(home, id), unblocked.state);
});

test("edge: keeps the worker without --fresh", () => {
	using home = createTaskHome();
	const id = createBlocked(home);

	const unblocked = JSON.parse(mustRunTask(home.path, ["unblock", id]));

	assert.equal(unblocked.state.worker_id, "homelab");
	assert.equal(readState(home, id).worker_id, "homelab");
});

test("edge: refuses --fresh with a value, twice and on another command", () => {
	using home = createTaskHome();
	const id = createBlocked(home);
	const before = readStoreText(home.path);
	const caseList = [
		{ argumentList: ["unblock", id, "--fresh=1"], code: "unknown" },
		{ argumentList: ["unblock", id, "--fresh", "--fresh"], code: "repeated" },
		{
			argumentList: ["block", id, "--note", "wait", "--fresh"],
			code: "unknown",
		},
		{ argumentList: ["get", id, "--fresh"], code: "unknown" },
	];

	for (const { argumentList, code } of caseList) {
		readRefusal(runTask(home.path, argumentList), {
			code: `error.cli.option.${code}`,
			detail: { option: "--fresh" },
			status: 2,
		});
	}
	assert.deepEqual(readStoreText(home.path), before);
});

test("edge: shows --fresh in the help without a value", () => {
	const result = runCommand(["--help"]);

	const lineList = result.stdout.split("\n").map((line) => line.trim());
	const line = lineList.find((text) => text.startsWith("--fresh "));
	assert.ok(line !== undefined && !line.includes("<"), result.stdout);
});
