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

const assertUpdated = (command: string[], status: string) => {
	using home = createTaskHome();
	const { id } = createUpdatable(home);
	const [name = "", ...optionList] = command;
	mustRunTask(home.path, [name, id, ...optionList]);
	const file = writeChanged(home.path, [retitle]);
	const argumentList = ["update", id, file, "--worker", "homelab"];

	const task = JSON.parse(mustRunTask(home.path, argumentList));

	assert.equal(task.title, title);
	assert.equal(task.state.status, status);
	assert.equal(task.state.worker_id, "homelab");
};

test("updates a paused and a blocked task", () => {
	assertUpdated(["pause"], "paused");
	assertUpdated(["block", "--note", "wait"], "blocked");
});

const assertRefused = (home: string, { id, status, argumentList }: Refused) => {
	const before = readStoreText(home);

	const result = runTask(home, ["update", id, ...argumentList]);

	readRefusal(result, {
		code: "error.task.status.not_allowed",
		detail: { task: id, command: "task update", status },
		status: 1,
	});
	assert.deepEqual(readStoreText(home), before);
};

test("edge: refuses an available and a discarded task", () => {
	using home = createTaskHome();
	const { id } = createUpdatable(home);
	const file = writeChanged(home.path, [retitle]);
	const worker = ["--worker", "homelab"];

	mustChangeProject(home.path, "start");
	for (const argumentList of [[file], worker]) {
		assertRefused(home.path, { id, status: "available", argumentList });
	}
	mustRunTask(home.path, ["discard", id]);
	for (const argumentList of [[file], worker]) {
		assertRefused(home.path, { id, status: "discarded", argumentList });
	}
});

test("edge: refuses to write a locked record", () => {
	using home = createTaskHome();
	const { id, folder } = createUpdatable(home);
	const recordFile = join(folder, "record.md");
	writeText(`${recordFile}.lock`, "other");
	const file = writeChanged(home.path, [retitle]);
	const before = readStoreText(home.path);
	const argumentList = ["update", id, file, "--worker", "homelab"];

	const result = runTask(home.path, argumentList);

	readRefusal(result, {
		code: "error.store.task.locked",
		detail: { file: recordFile },
		status: 1,
	});
	assert.deepEqual(readStoreText(home.path), before);
});
