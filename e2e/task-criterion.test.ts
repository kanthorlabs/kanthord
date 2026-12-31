import assert from "node:assert/strict";
import { test } from "node:test";
import { readLineList } from "./support/home.ts";
import { assertRefused } from "./support/project.ts";
import {
	createTask,
	createTaskHome,
	listTask,
	taskText,
	writeTaskFile,
} from "./support/task.ts";

const code = "error.task.criterion.unmatched";

const usedCommand = "  used-link: node --test e2e/reset-used.test.ts\n";

const usedItem = "- **used-link**: A used link is refused with 410.\n";

const assertUnmatched = (change: [from: string, to: string], key: string) => {
	using home = createTaskHome();
	const [from, to] = change;
	assert.ok(taskText.includes(from), from);
	const file = writeTaskFile(home.path, taskText.replace(from, to));

	const result = createTask(home.path, file);

	assertRefused(result, { code, detail: { file, key } });
	assert.deepEqual(listTask(home.path, home.id), []);
};

test("refuses a Criterion without a command and a command without a Criterion", () => {
	assertUnmatched([usedCommand, ""], "used-link");
	assertUnmatched([usedItem, ""], "used-link");
});

test("edge: matches a key that every object has as a property", () => {
	assertUnmatched(
		[usedItem, `${usedItem}- **constructor**: It is built.\n`],
		"constructor",
	);
});

test("edge: reports a command without a Criterion next to an error of the form", () => {
	using home = createTaskHome();
	const text = taskText
		.replace(usedCommand, "")
		.replace("limits_time: 60m", "limits_time: 1.5h");
	const file = writeTaskFile(home.path, text);

	const result = createTask(home.path, file);

	assert.equal(result.status, 1, result.stderr);
	assert.deepEqual(
		readLineList(result.stderr).map(({ code, detail }) => ({ code, detail })),
		[
			{
				code: "error.task.record.invalid",
				detail: { file, property: "limits_time" },
			},
			{ code, detail: { file, key: "used-link" } },
		],
	);
	assert.deepEqual(listTask(home.path, home.id), []);
});
