import assert from "node:assert/strict";
import { join, relative } from "node:path";
import { test } from "node:test";
import { projectName } from "./support/bind.ts";
import { copyFolder } from "./support/file.ts";
import { createHome, runAtHome, startAtHome } from "./support/home.ts";
import { readText } from "./support/hook.ts";
import { mustChangeProject } from "./support/project-change.ts";
import { createTaskHome, locateTask, mustCreateTask } from "./support/task.ts";

const taskName = "reset-table";

const task = `${projectName}/${taskName}`;

const worker = "homelab";

const refused = "error.task.status.not_allowed";

const reachListByStatus = {
	pending: [],
	available: [["project", "start", projectName]],
	paused: [["task", "pause", task]],
	blocked: [["task", "block", task, "--note", "wait"]],
	discarded: [["task", "discard", task]],
};

const argumentListByCommand = {
	"task create": ["task", "create", "task.md", "--project", projectName],
	"task list": ["task", "list"],
	"task get": ["task", "get", task],
	"task pause": ["task", "pause", task],
	"task resume": ["task", "resume", task],
	"task block": ["task", "block", task, "--note", "wait"],
	"task unblock": ["task", "unblock", task],
	"task discard": ["task", "discard", task],
	"task delete": ["task", "delete", task],
	"task update": ["task", "update", task, "--worker", worker],
	"project start": ["project", "start", projectName],
	"project stop": ["project", "stop", projectName],
};

type Status = keyof typeof reachListByStatus;

type Command = keyof typeof argumentListByCommand;

type Row = [
	command: Command,
	status: Status,
	exit: number,
	code: string | null,
	after: Status | null,
];

const rowList: Row[] = [
	["task create", "pending", 0, null, "pending"],
	["task create", "available", 0, null, "available"],
	["task create", "paused", 0, null, "paused"],
	["task create", "blocked", 0, null, "blocked"],
	["task create", "discarded", 0, null, "discarded"],
	["task list", "pending", 0, null, "pending"],
	["task list", "available", 0, null, "available"],
	["task list", "paused", 0, null, "paused"],
	["task list", "blocked", 0, null, "blocked"],
	["task list", "discarded", 0, null, "discarded"],
	["task get", "pending", 0, null, "pending"],
	["task get", "available", 0, null, "available"],
	["task get", "paused", 0, null, "paused"],
	["task get", "blocked", 0, null, "blocked"],
	["task get", "discarded", 0, null, "discarded"],
	["task pause", "pending", 0, null, "paused"],
	["task pause", "available", 0, null, "paused"],
	["task pause", "paused", 1, refused, "paused"],
	["task pause", "blocked", 1, refused, "blocked"],
	["task pause", "discarded", 1, refused, "discarded"],
	["task resume", "pending", 1, refused, "pending"],
	["task resume", "available", 1, refused, "available"],
	["task resume", "paused", 0, null, "pending"],
	["task resume", "blocked", 1, refused, "blocked"],
	["task resume", "discarded", 1, refused, "discarded"],
	["task block", "pending", 0, null, "blocked"],
	["task block", "available", 0, null, "blocked"],
	["task block", "paused", 1, refused, "paused"],
	["task block", "blocked", 1, refused, "blocked"],
	["task block", "discarded", 1, refused, "discarded"],
	["task unblock", "pending", 1, refused, "pending"],
	["task unblock", "available", 1, refused, "available"],
	["task unblock", "paused", 1, refused, "paused"],
	["task unblock", "blocked", 0, null, "pending"],
	["task unblock", "discarded", 1, refused, "discarded"],
	["task discard", "pending", 0, null, "discarded"],
	["task discard", "available", 0, null, "discarded"],
	["task discard", "paused", 0, null, "discarded"],
	["task discard", "blocked", 0, null, "discarded"],
	["task discard", "discarded", 1, refused, "discarded"],
	["task delete", "pending", 0, null, null],
	["task delete", "available", 0, null, null],
	["task delete", "paused", 0, null, null],
	["task delete", "blocked", 0, null, null],
	["task delete", "discarded", 0, null, null],
	["task update", "pending", 0, null, "pending"],
	["task update", "available", 1, refused, "available"],
	["task update", "paused", 0, null, "paused"],
	["task update", "blocked", 0, null, "blocked"],
	["task update", "discarded", 1, refused, "discarded"],
	["project start", "pending", 0, null, "available"],
	["project start", "available", 0, null, "available"],
	["project start", "paused", 0, null, "paused"],
	["project start", "blocked", 0, null, "blocked"],
	["project start", "discarded", 0, null, "discarded"],
	["project stop", "pending", 0, null, "pending"],
	["project stop", "available", 0, null, "pending"],
	["project stop", "paused", 0, null, "paused"],
	["project stop", "blocked", 0, null, "blocked"],
	["project stop", "discarded", 0, null, "discarded"],
];

type Place = { home: string; stateFile: string };

type Result = Awaited<ReturnType<typeof startAtHome>>;

type OutcomeParams = { result: Result; before: string };

const readState = async ({ home, stateFile }: Place) =>
	await readText(home, stateFile);

const readOutputStatus = (command: Command, output: string) => {
	const shown = JSON.parse(output);
	return command.startsWith("project ")
		? shown.tasks[0].status
		: shown.state.status;
};

const assertRefused = async (
	place: Place,
	[, status, , code]: Row,
	params: OutcomeParams,
) => {
	const { result, before } = params;
	const failure = JSON.parse(result.stderr);
	assert.equal(failure.code, code, result.stderr);
	assert.equal(failure.detail.status, status, result.stderr);
	assert.equal(await readState(place), before);
};

const assertRemoved = async ({ home }: Place) => {
	const argumentList = ["--json", ...argumentListByCommand["task get"]];
	const result = await startAtHome(home, argumentList);
	assert.equal(result.status, 1, result.stdout);
	assert.equal(JSON.parse(result.stderr).code, "error.store.task.unknown");
};

const assertUpdated = async (
	place: Place,
	[, , , , after]: Row,
	params: OutcomeParams,
) => {
	const shown = JSON.parse(params.result.stdout).state;
	const stored = JSON.parse(await readState(place));
	assert.deepEqual([shown.status, shown.worker_id], [after, worker]);
	assert.deepEqual([stored.status, stored.worker_id], [after, worker]);
};

const assertStatus = async (
	place: Place,
	[command, status, , , after]: Row,
	params: OutcomeParams,
) => {
	const { result, before } = params;
	const isKept = after === status;
	const isPrinted = command === "task list" || command === "task get";
	if (isKept) assert.equal(await readState(place), before);
	if (isKept && !isPrinted) return;
	assert.equal(readOutputStatus(command, result.stdout), after);
	assert.equal(JSON.parse(await readState(place)).status, after);
};

const assertCase = async (place: Place, row: Row) => {
	const [command, , exit, code, after] = row;
	const before = await readState(place);
	const argumentList = ["--json", ...argumentListByCommand[command]];
	const result = await startAtHome(place.home, argumentList);
	assert.equal(result.status, exit, `${result.stderr}${result.stdout}`);
	const outcome = { result, before };
	if (code !== null) return await assertRefused(place, row, outcome);
	assert.equal(result.stderr, "");
	if (after === null) return assertRemoved(place);
	if (command === "task update") {
		return await assertUpdated(place, row, outcome);
	}
	await assertStatus(place, row, outcome);
};

const makeStore = async (place: Place, status: Status) => {
	for (const argumentList of reachListByStatus[status]) {
		const result = await runAtHome(place.home, ["--json", ...argumentList]);
		assert.equal(result.status, 0, result.stderr);
	}
	assert.equal(JSON.parse(await readState(place)).status, status);
};

test("runs each task command with a task in each status", async () => {
	await using base = await createTaskHome();
	await using root = await createHome();
	await mustChangeProject(base.path, "start");
	const { id } = await mustCreateTask(base.path, {
		name: taskName,
		project: projectName,
	});
	const folder = relative(base.path, locateTask(base, id));
	const stateFile = join(folder, "state.json");
	const statusList = Object.keys(reachListByStatus) as Status[];
	for (const status of statusList) {
		const home = await copyFolder(base.path, join(root.path, status));
		await makeStore({ home, stateFile }, status);
	}
	const pairList = Object.keys(argumentListByCommand).flatMap((command) =>
		statusList.map((status) => `${command}, ${status}`),
	);
	const namedList = rowList.map(([command, status]) => `${command}, ${status}`);
	assert.deepEqual(namedList, pairList);

	const resultList = await Promise.allSettled(
		rowList.map(async (row, index) => {
			const [, status] = row;
			const from = join(root.path, status);
			const home = await copyFolder(from, join(root.path, `${index}`));
			return assertCase({ home, stateFile }, row);
		}),
	);

	const failureList = resultList.flatMap((result, index) =>
		result.status === "rejected"
			? [`${namedList[index]}: ${result.reason}`]
			: [],
	);
	assert.deepEqual(failureList, []);
});
