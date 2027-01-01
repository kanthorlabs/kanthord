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

type Home = Awaited<ReturnType<typeof createTaskHome>>;

const createBlocked = async (home: Home) => {
	const file = await writeTaskFile(home.path, taskText);
	const optionList = ["--worker", "homelab"];
	const result = await createTask(home.path, file, { optionList });
	assert.equal(result.status, 0, result.stderr);
	const id: string = JSON.parse(result.stdout).id;
	await mustRunTask(home.path, ["block", id, "--note", "wait"]);
	return id;
};

const readState = async (home: Home, id: string) =>
	JSON.parse(await readTaskFile(locateTask(home, id), "state.json"));

test("sets the worker to null with --fresh", async () => {
	await using home = await createTaskHome();
	const id = await createBlocked(home);
	const { execution_id } = await readState(home, id);

	const unblocked = JSON.parse(
		await mustRunTask(home.path, ["unblock", id, "--fresh"]),
	);

	assert.equal(unblocked.state.status, "pending");
	assert.equal(unblocked.state.worker_id, null);
	assert.equal(unblocked.state.execution_id, execution_id);
	assert.deepEqual(await readState(home, id), unblocked.state);
});

test("edge: keeps the worker without --fresh", async () => {
	await using home = await createTaskHome();
	const id = await createBlocked(home);

	const unblocked = JSON.parse(await mustRunTask(home.path, ["unblock", id]));

	assert.equal(unblocked.state.worker_id, "homelab");
	assert.equal((await readState(home, id)).worker_id, "homelab");
});

test("edge: refuses --fresh with a value, twice and on another command", async () => {
	await using home = await createTaskHome();
	const id = await createBlocked(home);
	const before = await readStoreText(home.path);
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
		readRefusal(await runTask(home.path, argumentList), {
			code: `error.cli.option.${code}`,
			detail: { option: "--fresh" },
			status: 2,
		});
	}
	assert.deepEqual(await readStoreText(home.path), before);
});

test("edge: shows --fresh in the help without a value", async () => {
	const result = await runCommand(["--help"]);

	const lineList = result.stdout.split("\n").map((line) => line.trim());
	const line = lineList.find((text) => text.startsWith("--fresh "));
	assert.ok(line !== undefined && !line.includes("<"), result.stdout);
});
