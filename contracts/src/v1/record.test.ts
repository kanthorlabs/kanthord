import assert from "node:assert/strict";
import { test } from "node:test";
import { readRecord, writeRecord } from "./record.ts";
import { TaskStatus, taskDefinition } from "./task.ts";

const task = {
	id: "task_01M981GB8RE1MZAT152CFPM7ZZ",
	name: "Add a health endpoint",
	status: TaskStatus.available,
	verification: [],
	requirement: "Do it.",
	criterion: "Keep it small.",
};

test("the writer refuses a row that breaks the schema", () => {
	assert.throws(() => writeRecord(taskDefinition, { ...task, name: "a\nb" }));
	assert.throws(() => writeRecord(taskDefinition, { ...task, id: "bad" }));
});

test("the writer and the reader keep a heading inside a mixed fence", () => {
	const requirement = "~~~\n```\n## Not a section\n~~~";
	const text = writeRecord(taskDefinition, { ...task, requirement });
	assert.equal(readRecord(taskDefinition, text).row?.requirement, requirement);
});
