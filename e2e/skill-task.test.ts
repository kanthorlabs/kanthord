import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { parse } from "yaml";
import { addBranch, locateRemote, mustBind } from "./support/bind.ts";
import { writeText } from "./support/home.ts";
import {
	createProject,
	locateProject,
	readProjectRecord,
	readProjectState,
} from "./support/project.ts";
import {
	createScriptHome,
	runCreate,
	scriptProject,
} from "./support/skill-script.ts";

const repositoryBind = [
	scriptProject,
	"repository",
	"api",
	"local/api",
	"--ref-base=release",
];

const llmBind = [scriptProject, "llm", "sol", "scripted/happy-path:high"];

const addProject = (home: string) => {
	addBranch(locateRemote(home, "api"), "release");
	const file = join(home, "report-export.md");
	writeText(file, runCreate(home, ["--project"]).stdout);
	const created = createProject(home, file);
	assert.equal(created.status, 0, created.stderr);
	const id: string = JSON.parse(created.stdout).id;
	return id;
};

const addBoundProject = (home: string) => {
	const id = addProject(home);
	mustBind(home, repositoryBind);
	mustBind(home, llmBind);
	return id;
};

const readProjectText = (home: string, id: string) => [
	readProjectRecord(home, id),
	readProjectState(home, id),
];

const readTask = (folder: string) => {
	const text = readFileSync(join(folder, "record.md"), "utf8");
	const end = text.indexOf("\n---\n");
	const state = readFileSync(join(folder, "state.json"), "utf8");
	return {
		folder,
		text,
		record: parse(text.slice(4, end)),
		state: JSON.parse(state),
	};
};

const listTask = (home: string, id: string) => {
	const folder = join(locateProject(home, id), "task");
	if (!existsSync(folder)) return [];
	return readdirSync(folder)
		.map((task) => readTask(join(folder, task)))
		.sort((one, other) => one.record.name.localeCompare(other.record.name));
};

const listName = (home: string, id: string) =>
	listTask(home, id).map(({ record }) => record.name);

const assertRefused = (result: ReturnType<typeof runCreate>) => {
	assert.equal(result.status, 2, `${result.stderr}${result.stdout}`);
	assert.equal(result.stdout, "");
};

test("writes one task for each story and leaves the project as it was", () => {
	using home = createScriptHome();
	const id = addBoundProject(home.path);
	const before = readProjectText(home.path, id);

	const result = runCreate(home.path);

	assert.equal(result.status, 0, result.stderr);
	assert.deepEqual(readProjectText(home.path, id), before);
	const taskList = listTask(home.path, id);
	assert.deepEqual(
		taskList.map(({ record }) => ({
			name: record.name,
			project_id: record.project_id,
			dependencies: record.dependencies,
			bindings: record.bindings,
			limits_time: record.limits_time,
		})),
		[
			{
				name: "csv-command",
				project_id: id,
				dependencies: ["csv-writer"],
				bindings: {
					repository: { name: "api", ref_target: "release" },
					llm: { name: "sol" },
				},
				limits_time: "2h",
			},
			{
				name: "csv-writer",
				project_id: id,
				dependencies: [],
				bindings: {
					repository: { name: "api", ref_target: "release" },
					llm: { name: "sol" },
				},
				limits_time: "60m",
			},
		],
	);
	assert.deepEqual(
		taskList.map(({ state }) => state.status),
		["pending", "pending"],
	);
});

test("edge: refuses when no project has the name", () => {
	using home = createScriptHome();

	const result = runCreate(home.path);

	assertRefused(result);
	assert.ok(result.stderr.includes("project create"), result.stderr);
});

test("edge: refuses a project that lacks a binding", () => {
	using home = createScriptHome();
	const id = addProject(home.path);

	const unbound = runCreate(home.path);
	mustBind(home.path, repositoryBind);
	const modelless = runCreate(home.path);

	assertRefused(unbound);
	const repository = `project bind ${scriptProject} repository api`;
	assert.ok(unbound.stderr.includes(repository), unbound.stderr);
	assertRefused(modelless);
	const llm = `project bind ${scriptProject} llm sol`;
	assert.ok(modelless.stderr.includes(llm), modelless.stderr);
	assert.deepEqual(listTask(home.path, id), []);
});

test("edge: refuses a project that has a task, and --add writes the others", () => {
	using home = createScriptHome();
	const id = addBoundProject(home.path);
	assert.equal(runCreate(home.path).status, 0);
	const [command, writer] = listTask(home.path, id);
	assert.ok(command !== undefined && writer !== undefined);
	rmSync(command.folder, { recursive: true });
	const before = readProjectText(home.path, id);

	const refused = runCreate(home.path);
	const nameList = listName(home.path, id);
	const added = runCreate(home.path, ["--add"]);

	assertRefused(refused);
	assert.deepEqual(nameList, ["csv-writer"]);
	assert.equal(added.status, 0, added.stderr);
	assert.deepEqual(listName(home.path, id), ["csv-command", "csv-writer"]);
	assert.equal(listTask(home.path, id)[1]?.folder, writer.folder);
	assert.deepEqual(readProjectText(home.path, id), before);
});

test("edge: --replace writes the tasks of a stopped project again", () => {
	using home = createScriptHome();
	const id = addBoundProject(home.path);
	assert.equal(runCreate(home.path).status, 0);
	const oldList = listTask(home.path, id).map(({ folder }) => folder);
	const before = readProjectText(home.path, id);

	const result = runCreate(home.path, ["--replace"]);

	assert.equal(result.status, 0, result.stderr);
	assert.deepEqual(listName(home.path, id), ["csv-command", "csv-writer"]);
	assert.deepEqual(oldList.filter(existsSync), []);
	assert.deepEqual(readProjectText(home.path, id), before);
});

test("edge: --replace refuses when a task is not pending", () => {
	using home = createScriptHome();
	const id = addBoundProject(home.path);
	assert.equal(runCreate(home.path).status, 0);
	const [, writer] = listTask(home.path, id);
	assert.ok(writer !== undefined);
	const blocked = { ...writer.state, status: "blocked" };
	writeText(join(writer.folder, "state.json"), JSON.stringify(blocked));
	const before = listTask(home.path, id);

	const result = runCreate(home.path, ["--replace"]);

	assertRefused(result);
	assert.deepEqual(listTask(home.path, id), before);
});

test("edge: keeps a branch that YAML reads as a number as text", () => {
	using home = createScriptHome();
	const id = addBoundProject(home.path);
	addBranch(locateRemote(home.path, "api"), "2026");
	mustBind(home.path, [...repositoryBind.slice(0, 4), "--ref-base=2026"]);

	const result = runCreate(home.path);

	assert.equal(result.status, 0, result.stderr);
	const [task] = listTask(home.path, id);
	assert.equal(task?.record.bindings.repository.ref_target, "2026");
});
