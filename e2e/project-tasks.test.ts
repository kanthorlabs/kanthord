import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { mustBind, projectName } from "./support/bind.ts";
import { readLineList, runAtHome } from "./support/home.ts";
import {
	createProject,
	projectText,
	readProjectRecord,
	readProjectState,
	writeProjectFile,
} from "./support/project.ts";
import { showProject, showProjectList } from "./support/project-store.ts";
import {
	changeFile,
	createTaskHome,
	createTaskList,
	locateTask,
	writeDependent,
	writeNamedFile,
} from "./support/task.ts";

const otherName = "billing";

test("prints the tasks of a project sorted by id, and none for a project without a task", () => {
	using home = createTaskHome();
	const text = projectText.replace(projectName, otherName);
	const created = createProject(home.path, writeProjectFile(home.path, text));
	assert.equal(created.status, 0, created.stderr);
	const bound = mustBind(home.path, [
		otherName,
		"llm",
		"luna",
		"scripted/happy-path:high",
	]);
	const stored = createTaskList(home.path, [
		writeDependent(home.path, {
			name: "reset-endpoint",
			dependencyList: ["reset-table"],
		}),
		writeNamedFile(home.path, "reset-email"),
		writeNamedFile(home.path, "reset-table"),
	]);
	assert.equal(stored.status, 0, stored.stderr);
	const [table, endpoint, email] = readLineList(stored.stdout);
	changeFile(join(locateTask(home, table.id), "state.json"), {
		from: '"pending"',
		to: '"completed"',
	});
	const expected = [
		{
			id: table.id,
			name: "reset-table",
			status: "completed",
			dependencies: [],
		},
		{
			id: endpoint.id,
			name: "reset-endpoint",
			status: "pending",
			dependencies: ["reset-table"],
		},
		{ id: email.id, name: "reset-email", status: "pending", dependencies: [] },
	];

	const shown = showProject(home.path, projectName);
	const listed = showProjectList(home.path);
	const rebound = mustBind(home.path, [
		projectName,
		"llm",
		"luna",
		"scripted/happy-path:low",
	]);

	assert.deepEqual(JSON.parse(created.stdout).tasks, []);
	assert.deepEqual(bound.tasks, []);
	assert.equal(shown.status, 0, shown.stderr);
	assert.equal(shown.stderr, "");
	const project = JSON.parse(shown.stdout);
	assert.equal(Object.keys(project).at(-1), "tasks");
	assert.equal(JSON.stringify(project.tasks), JSON.stringify(expected));
	assert.equal(listed.status, 0, listed.stderr);
	assert.equal(listed.stderr, "");
	const [first, other, ...restList] = readLineList(listed.stdout);
	assert.deepEqual(restList, []);
	assert.deepEqual(first, project);
	assert.equal(other.name, otherName);
	assert.deepEqual(other.tasks, []);
	assert.deepEqual(rebound.tasks, expected);
	const record = readProjectRecord(home.path, home.id);
	const state = readProjectState(home.path, home.id);
	assert.ok(!`${record}${state}`.includes("tasks"), `${record}${state}`);
});

test("edge: prints text for a person without --json", () => {
	using home = createTaskHome();
	const stored = createTaskList(home.path, [
		writeNamedFile(home.path, "reset-table"),
	]);
	assert.equal(stored.status, 0, stored.stderr);

	for (const argumentList of [["list"], ["get", projectName]]) {
		const result = runAtHome(home.path, ["project", ...argumentList]);

		assert.equal(result.status, 0, result.stderr);
		assert.ok(result.stdout.includes(projectName), result.stdout);
	}
});
