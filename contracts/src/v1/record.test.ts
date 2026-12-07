import assert from "node:assert/strict";
import { test } from "node:test";
import { errorListOf } from "../error.ts";
import { RecordFormatError, RecordValueError } from "./error.ts";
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

const codeListOf = (act: () => unknown): string[] => {
	try {
		act();
		return [];
	} catch (error) {
		return errorListOf(error).map((item) => item.code);
	}
};

test("the writer refuses a row that breaks the schema", () => {
	assert.deepEqual(
		codeListOf(() => writeRecord(taskDefinition, { ...task, name: "a\nb" })),
		["error.task.name.malformed_pattern"],
	);
	assert.deepEqual(
		codeListOf(() => writeRecord(taskDefinition, { ...task, id: "bad" })),
		["error.task.id.malformed_pattern"],
	);
});

test("the writer refuses a level 2 heading in the text of a section", () => {
	assert.deepEqual(
		codeListOf(() =>
			writeRecord(taskDefinition, { ...task, requirement: "## Heading" }),
		),
		["error.task.requirement.heading_in_text"],
	);
});

test("the writer and the reader keep a heading inside a mixed fence", () => {
	const requirement = "~~~\n```\n## Not a section\n~~~";
	const text = writeRecord(taskDefinition, { ...task, requirement });
	assert.equal(readRecord(taskDefinition, text).requirement, requirement);
});

test("an error is an Error of its kind and its message is its code", () => {
	try {
		readRecord(taskDefinition, "no frontmatter");
		assert.fail("the reader accepted a file with no frontmatter");
	} catch (error) {
		assert.ok(error instanceof RecordFormatError);
		assert.ok(error instanceof Error);
		assert.equal(error.message, "error.task.frontmatter.missing");
		assert.equal(error.code, error.message);
	}
	try {
		writeRecord(taskDefinition, { ...task, id: "bad" });
		assert.fail("the writer accepted a malformed id");
	} catch (error) {
		assert.ok(error instanceof AggregateError);
		assert.equal(error.message, "error.task.record.invalid");
		assert.ok(error.errors[0] instanceof RecordValueError);
	}
});

test("an error code outside the scoped form is refused", () => {
	assert.throws(() => new RecordFormatError("Something went wrong"));
	assert.throws(() => new RecordFormatError("error.task"));
});
