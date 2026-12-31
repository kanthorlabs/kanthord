import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { addBranch, bindApi, locateRemote } from "./support/bind.ts";
import { writeText } from "./support/home.ts";
import {
	createTaskHome,
	mustRunTask,
	readTaskFile,
	startTask,
	storedProjectId,
	storedTaskId,
	storedTaskText,
	taskText,
	writeTaskFile,
} from "./support/task.ts";
import {
	changeText,
	createUpdatable,
	readBoth,
	retitle,
	taskName,
	writeChanged,
} from "./support/task-update.ts";

const changeList: [string, string][] = [
	retitle,
	[
		"What exists now, what to build, and what must not change.",
		"The endpoint is missing. Build it.",
	],
	[
		"  used-link: node --test e2e/reset-used.test.ts",
		"  old-link: node --test e2e/reset-old.test.ts",
	],
	[
		"- **used-link**: A used link is refused with 410.",
		"- **old-link**: An old link is refused with 410.",
	],
	["limits_time: 60m", "limits_time: 2h"],
	["limits_retry: 3", "limits_retry: 0"],
	["type: feat", "type: fix"],
];

test("replaces the parts that can change and keeps the state", () => {
	using home = createTaskHome();
	const { id, folder } = createUpdatable(home);
	const state = readTaskFile(folder, "state.json");
	const file = writeChanged(home.path, changeList);

	const output = mustRunTask(home.path, ["update", id, file]);

	const stored = changeText(storedTaskText, changeList)
		.replace(storedTaskId, id)
		.replace(storedProjectId, home.id);
	assert.equal(readTaskFile(folder, "record.md"), stored);
	assert.equal(readTaskFile(folder, "state.json"), state);
	assert.equal(output, mustRunTask(home.path, ["get", id]));
	const task = JSON.parse(output);
	assert.equal(task.id, id);
	assert.equal(task.project_id, home.id);
	assert.equal(task.title, "Add the endpoint that resets a password");
	assert.equal(task.requirement, "The endpoint is missing. Build it.");
	assert.deepEqual(task.criterion, {
		"fresh-link": "A fresh link changes the password.",
		"old-link": "An old link is refused with 410.",
	});
	assert.equal(
		task.verification["old-link"],
		"node --test e2e/reset-old.test.ts",
	);
	assert.equal(task.limits_time, "2h");
	assert.equal(task.limits_retry, 0);
	assert.deepEqual(task.coding, { type: "fix" });
});

test("edge: writes nothing for a file with the stored content", () => {
	using home = createTaskHome();
	const { folder } = createUpdatable(home);
	addBranch(locateRemote(home.path, "api"), "release");
	const bound = bindApi(home.path, ["--ref-base", "release"]);
	assert.equal(bound.status, 0, bound.stderr);
	const before = readBoth(folder);
	const file = writeTaskFile(home.path, taskText);
	const argumentList = ["update", `account-recovery/${taskName}`, file];

	const output = mustRunTask(home.path, argumentList);

	assert.equal(JSON.parse(output).bindings.repository.ref_target, "main");
	assert.deepEqual(readBoth(folder), before);
});

test("edge: ends 8 updates of one task at the same moment with 0", async () => {
	using home = createTaskHome();
	const { id } = createUpdatable(home);
	const retryList = Array.from({ length: 8 }, (_, index) => index + 4);
	const fileList = retryList.map((retry) => {
		const text = changeText(taskText, [
			["limits_retry: 3", `limits_retry: ${retry}`],
		]);
		const path = join(home.path, `retry-${retry}.md`);
		writeText(path, text);
		return path;
	});

	const resultList = await Promise.all(
		fileList.map((file) => startTask(home.path, ["update", id, file])),
	);

	for (const { status, stderr } of resultList) {
		assert.equal(status, 0, stderr);
	}
	const task = JSON.parse(mustRunTask(home.path, ["get", id]));
	assert.ok(retryList.includes(task.limits_retry), `${task.limits_retry}`);
	assert.equal(task.name, taskName);
});
