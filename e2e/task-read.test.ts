import assert from "node:assert/strict";
import { test } from "node:test";
import { projectName } from "./support/bind.ts";
import { readLineList, runAtHome } from "./support/home.ts";
import { mustChangeProject } from "./support/project-change.ts";
import {
	createSecondProject,
	createTaskHome,
	mustCreateGraph,
	mustCreateTask,
	mustRunTask,
	secondProjectName,
} from "./support/task.ts";

const stopped = { reason: "project_stopped" };

const readWaiting = async (home: string, task: string) =>
	JSON.parse(await mustRunTask(home, ["get", task])).waiting;

test("finds a task by its id and its name and lists the tasks of two projects", async () => {
	await using home = await createTaskHome();
	const empty = await mustRunTask(home.path, ["list"]);
	const billing = await createSecondProject(home.path);
	const last = await mustCreateTask(home.path, {
		name: "invoice",
		project: secondProjectName,
	});
	const first = await mustCreateTask(home.path, {
		name: "reset-table",
		project: projectName,
	});
	const second = await mustCreateTask(home.path, {
		name: "reset-endpoint",
		project: projectName,
	});
	const caseList = [
		{ task: last, project: secondProjectName, id: billing },
		{ task: first, project: projectName, id: home.id },
		{ task: second, project: projectName, id: home.id },
	];
	const givenList = caseList.flatMap(({ task, project, id }) =>
		[task.id, `${project}/${task.name}`, `${id}/${task.name}`].map((given) => ({
			given,
			line: task.line,
		})),
	);

	assert.equal(empty, "");
	for (const { given, line } of givenList) {
		assert.equal(await mustRunTask(home.path, ["get", given]), line, given);
	}
	const sortedList = caseList
		.toSorted((one, other) =>
			`${one.id}/${one.task.id}` < `${other.id}/${other.task.id}` ? -1 : 1,
		)
		.map(({ task }) => task.line);
	assert.equal(await mustRunTask(home.path, ["list"]), sortedList.join(""));
});

test("edge: computes waiting when the task is printed", async () => {
	await using home = await createTaskHome();
	const idByName = await mustCreateGraph(home.path, {
		"reset-table": [],
		"reset-endpoint": ["reset-table"],
	});
	const endpoint = idByName.get("reset-endpoint") ?? "";
	const unfinished = {
		reason: "dependency_unfinished",
		dependency: "reset-table",
		status: "pending",
	};

	assert.deepEqual(await readWaiting(home.path, endpoint), [
		stopped,
		unfinished,
	]);
	await mustChangeProject(home.path, "start");
	const started = [{ ...unfinished, status: "available" }];
	assert.deepEqual(await readWaiting(home.path, endpoint), started);
	const line = readLineList(await mustRunTask(home.path, ["list"])).find(
		({ id }) => id === endpoint,
	);
	assert.deepEqual(line.waiting, started);
});

test("edge: prints text for a person without --json", async () => {
	await using home = await createTaskHome();
	const task = await mustCreateTask(home.path, {
		name: "reset-table",
		project: projectName,
	});

	for (const argumentList of [["list"], ["get", task.id]]) {
		const result = await runAtHome(home.path, ["task", ...argumentList]);

		assert.equal(result.status, 0, result.stderr);
		assert.ok(result.stdout.includes("reset-table"), result.stdout);
	}
});
