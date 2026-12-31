import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { rmSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { addBranch, locateRemote } from "./support/bind.ts";
import { locateRecord, locateStore, writeText } from "./support/home.ts";
import { childLimit } from "./support/limit.ts";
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

test("stores a ref_target of a second branch of the repository", () => {
	using home = createTaskHome();
	addBranch(locateRemote(home.path, "api"), "release");
	const file = writeTaskFile(home.path, withTarget("release"));

	const result = createTask(home.path, file);

	assert.equal(result.status, 0, result.stderr);
	const task = JSON.parse(result.stdout);
	assert.equal(task.bindings.repository.ref_target, "release");
	const record = readTaskFile(locateTask(home, task.id), "record.md");
	assert.ok(record.includes("ref_target: release\n"), record);
});

test("edge: refuses a ref_target that the repository does not have", () => {
	using home = createTaskHome();
	addBranch(locateRemote(home.path, "api"), "team/release");

	for (const branch of ["release", "team"]) {
		const file = writeTaskFile(home.path, withTarget(branch));

		const result = createTask(home.path, file);

		assertRefused(result, {
			code: unknownBranch,
			detail: { file, repository, branch },
		});
	}
	assert.deepEqual(listTask(home.path, home.id), []);
});

test("edge: refuses a null ref_target when the ref_base is gone", () => {
	using home = createTaskHome();
	const removed = spawnSync(
		"git",
		[
			"--git-dir",
			locateRemote(home.path, "api"),
			"update-ref",
			"-d",
			"refs/heads/main",
		],
		{ timeout: childLimit },
	);
	assert.equal(removed.status, 0);
	const file = writeTaskFile(home.path, taskText);

	const result = createTask(home.path, file);

	assertRefused(result, {
		code: unknownBranch,
		detail: { file, repository, branch: "main" },
	});
	assert.deepEqual(listTask(home.path, home.id), []);
});

test("edge: refuses a repository whose folder is gone", () => {
	using home = createTaskHome();
	rmSync(locateRemote(home.path, "api"), { recursive: true });
	const file = writeTaskFile(home.path, taskText);

	const result = createTask(home.path, file);

	assertRefused(result, {
		code: "error.repository.address.unreachable",
		detail: { file, address: home.address },
	});
	assert.deepEqual(listTask(home.path, home.id), []);
});

test("edge: refuses a repository record that was removed or cannot be read", () => {
	using home = createTaskHome();
	const file = writeTaskFile(home.path, taskText);
	const record = locateApi(home.path);
	writeText(record, "junk");

	assertRefused(createTask(home.path, file), {
		code: "error.repository.record.unreadable",
		detail: { file: record },
	});
	rmSync(join(record, ".."), { recursive: true });
	assertRefused(createTask(home.path, file), {
		code: "error.store.repository.unknown",
		detail: { file, repository },
	});
	assert.deepEqual(listTask(home.path, home.id), []);
});
