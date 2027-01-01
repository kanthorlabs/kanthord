import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { addBranch, locateRemote } from "./support/bind.ts";
import { removeBranch } from "./support/branch.ts";
import { removePath } from "./support/file.ts";
import { locateRecord, locateStore, writeText } from "./support/home.ts";
import { assertRefused } from "./support/project.ts";
import {
	createTask,
	createTaskHome,
	listTask,
	locateTask,
	readTaskFile,
	taskText,
	writeTaskFile,
} from "./support/task.ts";

const repository = "local/api";

const unknownBranch = "error.repository.branch.unknown";

const withTarget = (branch: string) =>
	taskText.replace("ref_target: null", `ref_target: ${branch}`);

const locateApi = (home: string) => locateRecord(locateStore(home), repository);

test("stores a ref_target of a second branch of the repository", async () => {
	await using home = await createTaskHome();
	await addBranch(locateRemote(home.path, "api"), "release");
	const file = await writeTaskFile(home.path, withTarget("release"));

	const result = await createTask(home.path, file);

	assert.equal(result.status, 0, result.stderr);
	const task = JSON.parse(result.stdout);
	assert.equal(task.bindings.repository.ref_target, "release");
	const record = await readTaskFile(locateTask(home, task.id), "record.md");
	assert.ok(record.includes("ref_target: release\n"), record);
});

test("edge: refuses a ref_target that the repository does not have", async () => {
	await using home = await createTaskHome();
	await addBranch(locateRemote(home.path, "api"), "team/release");

	for (const branch of ["release", "team"]) {
		const file = await writeTaskFile(home.path, withTarget(branch));

		const result = await createTask(home.path, file);

		assertRefused(result, {
			code: unknownBranch,
			detail: { file, repository, branch },
		});
	}
	assert.deepEqual(await listTask(home.path, home.id), []);
});

test("edge: refuses a null ref_target when the ref_base is gone", async () => {
	await using home = await createTaskHome();
	const removed = await removeBranch(locateRemote(home.path, "api"), "main");
	assert.equal(removed.status, 0);
	const file = await writeTaskFile(home.path, taskText);

	const result = await createTask(home.path, file);

	assertRefused(result, {
		code: unknownBranch,
		detail: { file, repository, branch: "main" },
	});
	assert.deepEqual(await listTask(home.path, home.id), []);
});

test("edge: refuses a repository whose folder is gone", async () => {
	await using home = await createTaskHome();
	await removePath(locateRemote(home.path, "api"));
	const file = await writeTaskFile(home.path, taskText);

	const result = await createTask(home.path, file);

	assertRefused(result, {
		code: "error.repository.address.unreachable",
		detail: { file, address: home.address },
	});
	assert.deepEqual(await listTask(home.path, home.id), []);
});

test("edge: refuses a repository record that was removed or cannot be read", async () => {
	await using home = await createTaskHome();
	const file = await writeTaskFile(home.path, taskText);
	const record = locateApi(home.path);
	await writeText(record, "junk");

	assertRefused(await createTask(home.path, file), {
		code: "error.repository.record.unreadable",
		detail: { file: record },
	});
	await removePath(join(record, ".."));
	assertRefused(await createTask(home.path, file), {
		code: "error.store.repository.unknown",
		detail: { file, repository },
	});
	assert.deepEqual(await listTask(home.path, home.id), []);
});
