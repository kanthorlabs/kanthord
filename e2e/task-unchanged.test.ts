import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { addBranch, bindApi, locateRemote } from "./support/bind.ts";
import { writeText } from "./support/home.ts";
import { locateProject, readProjectState } from "./support/project.ts";
import {
	createTask,
	createTaskHome,
	listTask,
	readStoreText,
	taskText,
	writeTaskFile,
} from "./support/task.ts";

type Home = ReturnType<typeof createTaskHome>;

type Stored = { file: string; output: string };

const create = (home: Home) => {
	const file = writeTaskFile(home.path, taskText);
	const result = createTask(home.path, file);
	assert.equal(result.status, 0, result.stderr);
	return { file, output: result.stdout };
};

const assertNotNew = (home: Home, { file, output }: Stored) => {
	const before = readStoreText(home.path);

	const result = createTask(home.path, file);

	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stderr, "");
	assert.equal(result.stdout, output);
	assert.equal(listTask(home.path, home.id).length, 1);
	assert.deepEqual(readStoreText(home.path), before);
};

test("keeps a null ref_target as the stored branch after another --ref-base", () => {
	using home = createTaskHome();
	const stored = create(home);
	addBranch(locateRemote(home.path, "api"), "release");
	const bound = bindApi(home.path, ["--ref-base", "release"]);
	assert.equal(bound.status, 0, bound.stderr);

	assertNotNew(home, stored);
	assert.equal(
		JSON.parse(stored.output).bindings.repository.ref_target,
		"main",
	);
});

test("edge: does not check the bindings of a file that is not new", () => {
	using home = createTaskHome();
	const stored = create(home);
	const state = JSON.parse(readProjectState(home.path, home.id));
	writeText(
		join(locateProject(home.path, home.id), "state.json"),
		JSON.stringify({ ...state, bindings: { ...state.bindings, llm: [] } }),
	);

	assertNotNew(home, stored);
});

test("edge: does not ask git for a file that is not new", () => {
	using home = createTaskHome();
	const stored = create(home);
	writeText(join(locateRemote(home.path, "api"), "HEAD"), "junk");

	assertNotNew(home, stored);
});
