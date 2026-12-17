import assert from "node:assert/strict";
import { test } from "node:test";
import { errorListOf } from "../error.ts";
import { RecordFormatError, RecordValueError } from "./error.ts";
import { Evidence, evidenceDefinition } from "./evidence.ts";
import { Execution, executionDefinition } from "./execution.ts";
import { coderOutputDefinition } from "./output.ts";
import { readRecord, writeRecord } from "./record.ts";
import { readRuntime, writeRuntime } from "./runtime.ts";
import { Task, type TaskRuntime, taskDefinition } from "./task.ts";

const task = {
	id: "task_01M981GB8RE1MZAT152CFPM7ZZ",
	name: "Add a health endpoint",
	verification: [],
	requirement: "Do it.",
	criterion: "Keep it small.",
};

const execution = {
	id: "execution_01M981GB8V1CQZ5GG4FAQQJ6X4",
	task_id: task.id,
	worker_id: "worker_01M981GB8V1CQZ5GG4FAQQJ6X3",
	platform: "container",
	model: "anthropic/claude-sonnet-4-6:off",
	revision: "unknown",
	started_at: 1,
	ended_at: 2,
	evidence: [],
};

const evidence = {
	id: "evidence_01M981GB8V1CQZ5GG4FAQQJ6X5",
	execution_id: execution.id,
	name: "Note",
	content: "Ran.",
};

const output = {
	summary: "Done.",
	decision: null,
	remaining: null,
	blocker: null,
	suggestion: null,
};

const openFence = "```\nlet a = 1;";

const errorCodeListOf = (error: unknown): string[] =>
	errorListOf(error).map((item) => item.code);

const writeCodeListOf = (row: Task): string[] => {
	try {
		writeRecord(taskDefinition, row);
		return [];
	} catch (error) {
		return errorCodeListOf(error);
	}
};

const readCodeListOf = (text: string): string[] => {
	try {
		readRecord(taskDefinition, text);
		return [];
	} catch (error) {
		return errorCodeListOf(error);
	}
};

const readRuntimeCodeListOf = (text: string): string[] => {
	try {
		readRuntime(text);
		return [];
	} catch (error) {
		return errorCodeListOf(error);
	}
};

const writeRuntimeCodeListOf = (runtime: TaskRuntime): string[] => {
	try {
		writeRuntime(runtime);
		return [];
	} catch (error) {
		return errorCodeListOf(error);
	}
};

test("happy case: the reader returns the row that the writer wrote", () => {
	const text = writeRecord(taskDefinition, task);
	assert.deepEqual(readRecord(taskDefinition, text), task);
});

test("edge case: the writer refuses a row that breaks the schema, holds the key __proto__ in a map, or holds a level 2 heading in a section", () => {
	assert.deepEqual(writeCodeListOf({ ...task, name: "a\nb" }), [
		"error.task.name.not_single_line",
	]);
	assert.deepEqual(writeCodeListOf({ ...task, id: "bad" }), [
		"error.task.id.malformed_pattern",
	]);
	assert.deepEqual(writeCodeListOf({ ...task, requirement: "## Heading" }), [
		"error.task.requirement.heading_in_text",
	]);
	assert.deepEqual(
		writeCodeListOf({
			...task,
			label: JSON.parse('{"__proto__":"x"}'),
		}),
		["error.task.label.malformed_key"],
	);
});

test("edge case: the reader and the writer remove what carries no meaning before they check a value", () => {
	const padded = {
		...task,
		id: ` ${task.id} `,
		name: `  ${task.name}\n`,
		label: { worker: " coder " },
		bindings: { repository: " git@github.com:user/repo.git#main " },
		externals: { jira: " https://jira.example.com/browse/K-1 " },
		verification: [" make ", "make test\n"],
		requirement: "\n\n    code\n\ntext\n\n",
		criterion: `${task.criterion}  \n`,
	};
	const clean = {
		...task,
		label: { worker: "coder" },
		bindings: { repository: "git@github.com:user/repo.git#main" },
		externals: { jira: "https://jira.example.com/browse/K-1" },
		verification: ["make", "make test"],
		requirement: "    code\n\ntext",
	};
	assert.deepEqual(Task.parse(padded), clean);
	const text = writeRecord(taskDefinition, padded);
	assert.equal(text, writeRecord(taskDefinition, clean));
	assert.deepEqual(readRecord(taskDefinition, text), clean);
	assert.deepEqual(readRecord(taskDefinition, `\uFEFF${text}`), clean);
	assert.deepEqual(
		readRecord(taskDefinition, text.replaceAll("\n", "\r\n")),
		clean,
	);
	assert.equal(
		Task.parse({ ...task, requirement: "line 1\r\nline 2\r\n" }).requirement,
		"line 1\nline 2",
	);
	assert.deepEqual(
		readRecord(
			taskDefinition,
			text
				.replace("## Requirement", "  ## Requirement  ")
				.replace("## Criterion", "##  Criterion ##"),
		),
		clean,
	);
	assert.deepEqual(
		writeCodeListOf({
			...task,
			verification: ["make", " make "],
		}),
		["error.task.verification.duplicated_command"],
	);
	assert.deepEqual(writeCodeListOf({ ...task, name: "   " }), [
		"error.task.name.too_small",
	]);
});

test("edge case: a section column refuses an empty text, a carriage return, a NUL character, a level 2 heading and a block that is still open before the next section, in memory as in a file", () => {
	const reasonByText = {
		"": "empty",
		"   ": "empty",
		"\n\n": "empty",
		"a\rb": "carriage_return",
		"a\u0000b": "null_character",
		"## Results": "heading_in_text",
		"a\n## Results\nb": "heading_in_text",
		"   ## Results": "heading_in_text",
		"Running\n---": "heading_in_text",
		[openFence]: "unclosed_block",
		"~~~\n## Not a section": "unclosed_block",
		"<!-- a note": "unclosed_block",
		"<script>\nrun();": "unclosed_block",
		"Text.\n\n- ```\n  code\n```\nlet a = 1;": "unclosed_block",
	};
	for (const [requirement, reason] of Object.entries(reasonByText)) {
		assert.deepEqual(
			writeCodeListOf({ ...task, requirement }),
			[`error.task.requirement.${reason}`],
			JSON.stringify(requirement),
		);
		assert.equal(Task.safeParse({ ...task, requirement }).success, false);
	}
	for (const requirement of [
		"# Title",
		"### Part",
		"> ## Quoted",
		"    ## Code",
		"```\n## Fenced\n```",
		"a\n\n---",
		"<div>\n## Inside",
		"- ```\n  code",
		"> ```\n> code",
	]) {
		const text = writeRecord(taskDefinition, { ...task, requirement });
		assert.equal(
			readRecord(taskDefinition, text).requirement,
			requirement,
			JSON.stringify(requirement),
		);
	}
	assert.equal(
		Execution.safeParse({ ...execution, error: null }).success,
		true,
	);
	assert.equal(Execution.safeParse({ ...execution, error: "" }).success, false);
	assert.deepEqual(
		Execution.safeParse({
			...execution,
			error: "a\n## x\nb",
		}).error?.issues.map((issue) => [issue.path.join("."), issue.message]),
		[["error", "heading_in_text"]],
	);
	assert.equal(
		Evidence.safeParse({ ...evidence, content: "Running\n---" }).success,
		false,
	);
	assert.equal(Evidence.safeParse({ ...evidence, content: "" }).success, false);
	assert.equal(
		Evidence.safeParse({ ...evidence, content: null }).success,
		false,
	);
	assert.equal(
		Evidence.safeParse({
			...evidence,
			content: null,
			verification: { command: "make", exit_code: 0, duration_ms: 1, round: 0 },
		}).success,
		true,
	);
	assert.equal(
		Evidence.safeParse({ ...evidence, content: null, link: "/etc/passwd" })
			.success,
		false,
	);
});

test("edge case: only the last section of a record accepts a block that is still open, because the end of the file closes it", () => {
	const caseList = [
		{ definition: taskDefinition, row: task },
		{ definition: executionDefinition, row: { ...execution, error: "x" } },
		{ definition: evidenceDefinition, row: evidence },
		{ definition: coderOutputDefinition, row: output },
	].flatMap(({ definition, row }) =>
		definition.sectionList.map((column, position) => ({
			name: `${definition.entity}.${column}`,
			isLast: position === definition.sectionList.length - 1,
			reasonList:
				definition.schema
					.safeParse({ ...row, [column]: openFence })
					.error?.issues.filter((issue) => issue.path[0] === column)
					.map((issue) => issue.message) ?? [],
		})),
	);
	for (const { name, isLast, reasonList } of caseList) {
		assert.equal(reasonList.includes("unclosed_block"), !isLast, name);
		assert.equal(reasonList.length === 0, isLast, name);
	}
	const text = writeRecord(taskDefinition, { ...task, criterion: openFence });
	assert.equal(readRecord(taskDefinition, text).criterion, openFence);
	assert.deepEqual(
		readCodeListOf(
			writeRecord(taskDefinition, task).replace(
				"## Requirement\n\nDo it.",
				`## Requirement\n\n${openFence}`,
			),
		),
		[
			"error.task.criterion.missing_section",
			"error.task.requirement.unclosed_block",
		],
	);
});

test("edge case: the reader returns the text of a section as the writer got it, with the indentation of its first line", () => {
	const requirement = "    code\n\ntext";
	const text = writeRecord(taskDefinition, { ...task, requirement });
	assert.equal(readRecord(taskDefinition, text).requirement, requirement);
	const content = "line 1\n\n  line 2";
	const evidence = {
		id: "evidence_01M981GB8V1CQZ5GG4FAQQJ6X5",
		execution_id: "execution_01M981GB8V1CQZ5GG4FAQQJ6X4",
		name: "Note",
		content,
	};
	assert.deepEqual(
		readRecord(evidenceDefinition, writeRecord(evidenceDefinition, evidence)),
		evidence,
	);
});

test("edge case: a task with empty sections is written and read with no value in them", () => {
	const empty = { ...task, requirement: null, criterion: null };
	const text = writeRecord(taskDefinition, empty);
	assert.ok(text.endsWith("---\n\n## Requirement\n\n## Criterion\n"));
	assert.deepEqual(readRecord(taskDefinition, text), empty);
	assert.deepEqual(writeCodeListOf({ ...empty, id: "bad" }), [
		"error.task.id.malformed_pattern",
	]);
	assert.deepEqual(
		writeCodeListOf({
			...task,
			requirement: undefined as unknown as null,
		}),
		["error.task.requirement.missing"],
	);
});

test("edge case: the writer and the reader keep a heading inside a mixed fence", () => {
	const requirement = "~~~\n```\n## Not a section\n~~~";
	const text = writeRecord(taskDefinition, { ...task, requirement });
	assert.equal(readRecord(taskDefinition, text).requirement, requirement);
});

test("edge case: the reader of a record file and the reader of a runtime file refuse a file that is no text", () => {
	for (const file of [undefined, null, 1, ["x"]]) {
		assert.deepEqual(readCodeListOf(file as unknown as string), [
			"error.task.file.invalid_type",
		]);
		assert.deepEqual(readRuntimeCodeListOf(file as unknown as string), [
			"error.task.runtime.malformed",
		]);
	}
});

test("edge case: the writer of a record file and the writer of a runtime file refuse a row that is missing or no object with the codes of the record", () => {
	const caseList = [
		{ row: undefined, reason: "missing" },
		{ row: null, reason: "empty" },
		{ row: "x", reason: "invalid_type" },
		{ row: 1, reason: "invalid_type" },
		{ row: ["x"], reason: "invalid_type" },
	];
	for (const item of caseList) {
		assert.deepEqual(writeCodeListOf(item.row as unknown as Task), [
			`error.task.record.${item.reason}`,
		]);
		assert.deepEqual(
			writeRuntimeCodeListOf(item.row as unknown as TaskRuntime),
			[`error.task.record.${item.reason}`],
		);
	}
});

test("edge case: an error is an Error of its kind, its message is its code, and its code has the scoped form", () => {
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
	assert.throws(() => new RecordFormatError("Something went wrong"));
	assert.throws(() => new RecordFormatError("error.task"));
	assert.throws(() => new RecordFormatError("error.task.bad"));
	assert.throws(() => new RecordFormatError("error.task.id.bad.more"));
});
