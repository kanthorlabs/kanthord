import assert from "node:assert/strict";
import { test } from "node:test";
import { readRefusal } from "./support/remote.ts";
import {
	createTaskHome,
	mustRunTask,
	readStoreText,
	runTask,
} from "./support/task.ts";
import {
	createUpdatable,
	readBoth,
	retitle,
	writeChanged,
} from "./support/task-update.ts";

const time = "2027-12-31T15:00:00+07:00";

const availableAt = Date.UTC(2027, 11, 31, 8);

const optionList = ["--worker", "homelab", "--available-at", time];

test("sets the worker and the time and keeps the record", async () => {
	await using home = await createTaskHome();
	const { id, folder } = await createUpdatable(home);
	const [record, state] = await readBoth(folder);

	const output = await mustRunTask(home.path, ["update", id, ...optionList]);

	const [sameRecord, changed] = await readBoth(folder);
	assert.deepEqual(sameRecord, record);
	const next = JSON.parse(changed?.text ?? "");
	assert.deepEqual(next, {
		...JSON.parse(state?.text ?? ""),
		worker_id: "homelab",
		available_at: availableAt,
		updated_at: next.updated_at,
	});
	assert.deepEqual(JSON.parse(output).state, next);
});

test("edge: changes both files for a file with --worker", async () => {
	await using home = await createTaskHome();
	const { id } = await createUpdatable(home);
	const file = await writeChanged(home.path, [retitle]);
	const argumentList = ["update", id, file, "--worker", "homelab"];

	const task = JSON.parse(await mustRunTask(home.path, argumentList));

	assert.equal(task.title, "Add the endpoint that resets a password");
	assert.equal(task.state.worker_id, "homelab");
	assert.equal(task.state.available_at < availableAt, true);
});

test("edge: asks for a file without a file and without an option", async () => {
	await using home = await createTaskHome();
	const { id } = await createUpdatable(home);
	const before = await readStoreText(home.path);

	const result = await runTask(home.path, ["update", id]);

	readRefusal(result, {
		code: "error.cli.argument.missing",
		detail: { argument: "file" },
		status: 2,
	});
	assert.deepEqual(await readStoreText(home.path), before);
});

test("edge: refuses a wrong argument and a wrong option", async () => {
	await using home = await createTaskHome();
	const { id } = await createUpdatable(home);

	readRefusal(await runTask(home.path, ["update"]), {
		code: "error.cli.argument.missing",
		detail: { argument: "task" },
		status: 2,
	});
	readRefusal(await runTask(home.path, ["update", id, "a.md", "b.md"]), {
		code: "error.cli.argument.unexpected",
		detail: { argument: "b.md" },
		status: 2,
	});
	readRefusal(
		await runTask(home.path, ["update", id, "--available-at", "2027"]),
		{
			code: "error.cli.option.invalid",
			detail: { option: "--available-at" },
			status: 2,
		},
	);
});
