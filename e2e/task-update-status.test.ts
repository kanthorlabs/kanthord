import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { writeText } from "./support/home.ts";
import { mustChangeProject } from "./support/project-change.ts";
import { readRefusal } from "./support/remote.ts";
import {
	createTaskHome,
	mustRunTask,
	readStoreText,
	runTask,
} from "./support/task.ts";
import {
	createUpdatable,
	retitle,
	writeChanged,
} from "./support/task-update.ts";

type Refused = { id: string; status: string; argumentList: string[] };

const title = "Add the endpoint that resets a password";

const assertUpdated = async (command: string[], status: string) => {
	await using home = await createTaskHome();
	const { id } = await createUpdatable(home);
	const [name = "", ...optionList] = command;
	await mustRunTask(home.path, [name, id, ...optionList]);
	const file = await writeChanged(home.path, [retitle]);
	const argumentList = ["update", id, file, "--worker", "homelab"];

	const task = JSON.parse(await mustRunTask(home.path, argumentList));

	assert.equal(task.title, title);
	assert.equal(task.state.status, status);
	assert.equal(task.state.worker_id, "homelab");
};

test("updates a paused and a blocked task", async () => {
	await assertUpdated(["pause"], "paused");
	await assertUpdated(["block", "--note", "wait"], "blocked");
});

const assertRefused = async (
	home: string,
	{ id, status, argumentList }: Refused,
) => {
	const before = await readStoreText(home);

	const result = await runTask(home, ["update", id, ...argumentList]);

	readRefusal(result, {
		code: "error.task.status.not_allowed",
		detail: { task: id, command: "task update", status },
		status: 1,
	});
	assert.deepEqual(await readStoreText(home), before);
};

test("edge: refuses an available and a discarded task", async () => {
	await using home = await createTaskHome();
	const { id } = await createUpdatable(home);
	const file = await writeChanged(home.path, [retitle]);
	const worker = ["--worker", "homelab"];

	await mustChangeProject(home.path, "start");
	for (const argumentList of [[file], worker]) {
		await assertRefused(home.path, { id, status: "available", argumentList });
	}
	await mustRunTask(home.path, ["discard", id]);
	for (const argumentList of [[file], worker]) {
		await assertRefused(home.path, { id, status: "discarded", argumentList });
	}
});

test("edge: refuses to write a locked record", async () => {
	await using home = await createTaskHome();
	const { id, folder } = await createUpdatable(home);
	const recordFile = join(folder, "record.md");
	await writeText(`${recordFile}.lock`, "other");
	const file = await writeChanged(home.path, [retitle]);
	const before = await readStoreText(home.path);
	const argumentList = ["update", id, file, "--worker", "homelab"];

	const result = await runTask(home.path, argumentList);

	readRefusal(result, {
		code: "error.store.task.locked",
		detail: { file: recordFile },
		status: 1,
	});
	assert.deepEqual(await readStoreText(home.path), before);
});
