import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import {
	addBranch,
	locateRemote,
	mustBind,
	projectName,
} from "./support/bind.ts";
import { setMode } from "./support/file.ts";
import { readLineList, writeText } from "./support/home.ts";
import {
	createTaskHome,
	createTaskList,
	dependencyText,
	listTask,
	locateTask,
	mustCreateTask,
	taskText,
	writeDependent,
	writeNamedFile,
	writeVariant,
} from "./support/task.ts";

type Expected = { file: string; dependency: string };

const unknown = "error.task.dependency.unknown";

const cyclic = "error.task.dependency.cyclic";

const mismatch = "error.task.dependency.ref_target_mismatch";

const listError = (result: Awaited<ReturnType<typeof createTaskList>>) => {
	assert.equal(result.status, 1, `${result.stderr}${result.stdout}`);
	assert.equal(result.stdout, "");
	return readLineList(result.stderr).map(({ code, detail }) => ({
		code,
		detail,
	}));
};

const refusal = (code: string, detail: Expected) => ({ code, detail });

const bindMirror = async (home: string) => {
	await addBranch(locateRemote(home, "api"), "release");
	await mustBind(home, [
		projectName,
		"repository",
		"mirror",
		"local/api",
		"--ref-base",
		"release",
	]);
};

const mirrorText = (dependencyList: string[]) =>
	dependencyText(dependencyList).replace("    name: api", "    name: mirror");

test("refuses a dependency that no task has and stores nothing", async () => {
	await using home = await createTaskHome();
	const valid = await writeNamedFile(home.path, "valid");
	const file = await writeDependent(home.path, {
		name: "first",
		dependencyList: ["valid", "gone"],
	});

	const result = await createTaskList(home.path, [valid, file]);

	assert.deepEqual(listError(result), [
		refusal(unknown, { file, dependency: "gone" }),
	]);
	assert.deepEqual(await listTask(home.path, home.id), []);
});

test("edge: refuses each file on a cycle and no file that leads to one", async () => {
	await using home = await createTaskHome();
	const above = await writeDependent(home.path, {
		name: "above",
		dependencyList: ["left"],
	});
	const left = await writeDependent(home.path, {
		name: "left",
		dependencyList: ["right"],
	});
	const right = await writeDependent(home.path, {
		name: "right",
		dependencyList: ["left"],
	});
	const self = await writeDependent(home.path, {
		name: "self",
		dependencyList: ["self"],
	});
	const valid = await writeNamedFile(home.path, "valid");

	const result = await createTaskList(home.path, [
		above,
		left,
		right,
		self,
		valid,
	]);

	assert.deepEqual(listError(result), [
		refusal(cyclic, { file: left, dependency: "right" }),
		refusal(cyclic, { file: right, dependency: "left" }),
		refusal(cyclic, { file: self, dependency: "self" }),
	]);
	assert.deepEqual(await listTask(home.path, home.id), []);
});

test("edge: refuses another branch of the repository of a dependency", async () => {
	await using home = await createTaskHome();
	await bindMirror(home.path);
	await mustCreateTask(home.path, { name: "stored", project: projectName });
	const near = await writeNamedFile(home.path, "near");
	const file = await writeVariant(home.path, {
		name: "far",
		text: mirrorText(["stored", "near"]),
	});

	const result = await createTaskList(home.path, [near, file]);

	assert.deepEqual(listError(result), [
		refusal(mismatch, { file, dependency: "stored" }),
		refusal(mismatch, { file, dependency: "near" }),
	]);
	assert.equal((await listTask(home.path, home.id)).length, 1);
});

test("edge: accepts the same branch of the repository under another name", async () => {
	await using home = await createTaskHome();
	await bindMirror(home.path);
	await mustCreateTask(home.path, { name: "stored", project: projectName });
	const file = await writeVariant(home.path, {
		name: "far",
		text: mirrorText(["stored"]).replace(
			"ref_target: null",
			"ref_target: main",
		),
	});

	const result = await createTaskList(home.path, [file]);

	assert.equal(result.status, 0, result.stderr);
	assert.equal((await listTask(home.path, home.id)).length, 2);
});

test("edge: finds a file of the command with a wrong property", async () => {
	await using home = await createTaskHome();
	const wrong = await writeVariant(home.path, {
		name: "wrong",
		text: taskText.replace("limits_time: 60m", "limits_time: 1.5h"),
	});
	const file = await writeDependent(home.path, {
		name: "first",
		dependencyList: ["wrong"],
	});

	const result = await createTaskList(home.path, [file, wrong]);

	assert.deepEqual(listError(result), [
		{
			code: "error.task.record.invalid",
			detail: { file: wrong, property: "limits_time" },
		},
	]);
	assert.deepEqual(await listTask(home.path, home.id), []);
});

test("edge: does not find a stored task with a broken state", async () => {
	await using home = await createTaskHome();
	const stored = await mustCreateTask(home.path, {
		name: "stored",
		project: projectName,
	});
	await writeText(join(locateTask(home, stored.id), "state.json"), "{");
	const file = await writeDependent(home.path, {
		name: "first",
		dependencyList: ["stored"],
	});

	const result = await createTaskList(home.path, [file]);

	assert.deepEqual(listError(result), [
		refusal(unknown, { file, dependency: "stored" }),
	]);
	assert.deepEqual(await listTask(home.path, home.id), [stored.id]);
});

test("edge: does not find a stored task with a state that is locked", async () => {
	await using home = await createTaskHome();
	const stored = await mustCreateTask(home.path, {
		name: "stored",
		project: projectName,
	});
	await setMode(join(locateTask(home, stored.id), "state.json"), 0);
	const file = await writeDependent(home.path, {
		name: "first",
		dependencyList: ["stored"],
	});

	const result = await createTaskList(home.path, [file]);

	assert.deepEqual(listError(result), [
		refusal(unknown, { file, dependency: "stored" }),
	]);
});
