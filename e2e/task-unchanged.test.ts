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

type Home = Awaited<ReturnType<typeof createTaskHome>>;

type Stored = { file: string; output: string };

const create = async (home: Home) => {
	const file = await writeTaskFile(home.path, taskText);
	const result = await createTask(home.path, file);
	assert.equal(result.status, 0, result.stderr);
	return { file, output: result.stdout };
};

const assertNotNew = async (home: Home, { file, output }: Stored) => {
	const before = await readStoreText(home.path);

	const result = await createTask(home.path, file);

	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stderr, "");
	assert.equal(result.stdout, output);
	assert.equal((await listTask(home.path, home.id)).length, 1);
	assert.deepEqual(await readStoreText(home.path), before);
};

test("keeps a null ref_target as the stored branch after another --ref-base", async () => {
	await using home = await createTaskHome();
	const stored = await create(home);
	await addBranch(locateRemote(home.path, "api"), "release");
	const bound = await bindApi(home.path, ["--ref-base", "release"]);
	assert.equal(bound.status, 0, bound.stderr);

	await assertNotNew(home, stored);
	assert.equal(
		JSON.parse(stored.output).bindings.repository.ref_target,
		"main",
	);
});

test("edge: does not check the bindings of a file that is not new", async () => {
	await using home = await createTaskHome();
	const stored = await create(home);
	const state = JSON.parse(await readProjectState(home.path, home.id));
	await writeText(
		join(locateProject(home.path, home.id), "state.json"),
		JSON.stringify({ ...state, bindings: { ...state.bindings, llm: [] } }),
	);

	await assertNotNew(home, stored);
});

test("edge: does not ask git for a file that is not new", async () => {
	await using home = await createTaskHome();
	const stored = await create(home);
	await writeText(join(locateRemote(home.path, "api"), "HEAD"), "junk");

	await assertNotNew(home, stored);
});
