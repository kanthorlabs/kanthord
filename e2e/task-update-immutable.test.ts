import assert from "node:assert/strict";
import { test } from "node:test";
import { mustBind, projectName } from "./support/bind.ts";
import { blockTask } from "./support/execution.ts";
import { readRefusal } from "./support/remote.ts";
import {
	createTaskHome,
	mustRunTask,
	readStoreText,
	runTask,
} from "./support/task.ts";
import {
	createUpdatable,
	listError,
	retitle,
	sortError,
	writeChanged,
} from "./support/task-update.ts";

const immutable = "error.task.field.immutable";

const otherName: [string, string] = [
	"name: password-reset-endpoint",
	"name: reset",
];

const otherType: [string, string] = ["type: feat", "type: fix"];

const bindSecondModel = (home: string) =>
	mustBind(home, [projectName, "llm", "sol", "scripted/happy-path:high"]);

test("refuses each part that cannot change and writes nothing", async () => {
	await using home = await createTaskHome();
	const { id } = await createUpdatable(home);
	await bindSecondModel(home.path);
	const file = await writeChanged(home.path, [
		retitle,
		otherName,
		["labels: {}", "labels: { os: linux }"],
		["dependencies: []", "dependencies: [reset-table]"],
		["name: luna", "name: sol"],
	]);
	const before = await readStoreText(home.path);

	const result = await runTask(home.path, ["update", id, file]);

	const propertyList = ["name", "labels", "dependencies", "bindings.llm.name"];
	assert.deepEqual(
		listError(result),
		sortError(
			propertyList.map((property) => ({
				code: immutable,
				detail: { file, property },
			})),
		),
		result.stderr,
	);
	assert.deepEqual(await readStoreText(home.path), before);
});

test("edge: refuses a file with an unknown property", async () => {
	await using home = await createTaskHome();
	const { id } = await createUpdatable(home);
	const file = await writeChanged(home.path, [
		["version: 1", "version: 1\ncolour: red"],
	]);
	const before = await readStoreText(home.path);

	const result = await runTask(home.path, ["update", id, file]);

	readRefusal(result, {
		code: "error.task.record.invalid",
		detail: { file, property: "colour" },
		status: 1,
	});
	assert.deepEqual(await readStoreText(home.path), before);
});

test("edge: refuses another type once the task has an execution", async () => {
	await using home = await createTaskHome();
	const { id } = await createUpdatable(home);
	await blockTask(home.path, id);
	const file = await writeChanged(home.path, [otherType]);
	const before = await readStoreText(home.path);

	const result = await runTask(home.path, ["update", id, file]);

	readRefusal(result, {
		code: immutable,
		detail: { file, property: "coding.type" },
		status: 1,
	});
	assert.deepEqual(await readStoreText(home.path), before);
	const kept = await writeChanged(home.path, [retitle]);
	await mustRunTask(home.path, ["update", id, kept]);
});

test("edge: names a binding that the project does not have next to it", async () => {
	await using home = await createTaskHome();
	const { id } = await createUpdatable(home);
	const file = await writeChanged(home.path, [["name: api", "name: web"]]);

	const result = await runTask(home.path, ["update", id, file]);

	assert.deepEqual(
		listError(result),
		sortError([
			{
				code: "error.task.binding.unknown",
				detail: { file, kind: "repository", binding: "web" },
			},
			{
				code: immutable,
				detail: { file, property: "bindings.repository.name" },
			},
		]),
		result.stderr,
	);
});

test("edge: keeps the state of a file with errors and --worker", async () => {
	await using home = await createTaskHome();
	const { id } = await createUpdatable(home);
	const file = await writeChanged(home.path, [
		otherName,
		["labels: {}", "labels: { os: linux }"],
	]);

	const result = await runTask(home.path, [
		"update",
		id,
		file,
		"--worker",
		"homelab",
	]);

	assert.equal(listError(result).length, 2);
	const task = JSON.parse(await mustRunTask(home.path, ["get", id]));
	assert.equal(task.state.worker_id, null);
});
