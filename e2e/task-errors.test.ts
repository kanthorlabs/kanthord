import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { projectName } from "./support/bind.ts";
import { readLineList, runAtHome } from "./support/home.ts";
import {
	createTask,
	createTaskHome,
	listTask,
	taskText,
	writeTaskFile,
} from "./support/task.ts";

type Change = [from: string, to: string];

const invalid = "error.task.record.invalid";

const unmatched = "error.task.criterion.unmatched";

const usedCommand = "  used-link: node --test e2e/reset-used.test.ts\n";

const fourChangeList: Change[] = [
	["name: password-reset-endpoint", "name: a--b"],
	["limits_time: 60m", "limits_time: 1.5h"],
	["kind: coding", "kind: coding # the kind"],
	[usedCommand, ""],
];

const applyChange = (changeList: Change[]) =>
	changeList.reduce((text, [from, to]) => {
		assert.ok(text.includes(from), from);
		return text.replace(from, () => to);
	}, taskText);

const listError = (result: ReturnType<typeof createTask>) => {
	assert.equal(result.status, 1, `${result.stderr}${result.stdout}`);
	assert.equal(result.stdout, "");
	return readLineList(result.stderr)
		.map(({ code, message, detail }) => {
			assert.equal(typeof message, "string");
			return { code, detail };
		})
		.sort((first, second) =>
			JSON.stringify(first).localeCompare(JSON.stringify(second)),
		);
};

const sortError = (errorList: object[]) =>
	errorList.toSorted((first, second) =>
		JSON.stringify(first).localeCompare(JSON.stringify(second)),
	);

const assertError = (changeList: Change[], errorList: [string, object][]) => {
	using home = createTaskHome();
	const file = writeTaskFile(home.path, applyChange(changeList));

	const result = createTask(home.path, file);

	const expected = errorList.map(([code, detail]) => ({
		code,
		detail: { file, ...detail },
	}));
	assert.deepEqual(listError(result), sortError(expected), result.stderr);
	assert.deepEqual(listTask(home.path, home.id), []);
};

test("prints one line for each wrong fact of a file and stores nothing", () => {
	using home = createTaskHome();
	const file = writeTaskFile(home.path, applyChange(fourChangeList));

	const result = createTask(home.path, file);

	assert.deepEqual(
		listError(result),
		sortError([
			{ code: invalid, detail: { file, property: "name" } },
			{ code: invalid, detail: { file, property: "limits_time" } },
			{ code: "error.task.comment.inline", detail: { file, line: 4 } },
			{ code: unmatched, detail: { file, key: "used-link" } },
		]),
	);
	const text = runAtHome(home.path, [
		"task",
		"create",
		file,
		"--project",
		projectName,
	]);
	assert.equal(text.status, 1, text.stderr);
	assert.equal(text.stdout, "");
	const lineList = text.stderr.split("\n").filter((line) => line !== "");
	assert.equal(lineList.length, 4, text.stderr);
	assert.ok(
		lineList.every((line) => line.startsWith("error.task.")),
		text.stderr,
	);
	assert.deepEqual(listTask(home.path, home.id), []);
});

test("edge: prints one line for each binding that the project does not have", () => {
	assertError(
		[
			["name: api", "name: web"],
			["name: luna", "name: sol"],
		],
		[
			["error.task.binding.unknown", { kind: "repository", binding: "web" }],
			["error.task.binding.unknown", { kind: "llm", binding: "sol" }],
		],
	);
});

test("edge: prints the branch, the name and each dependency next to a binding", () => {
	using home = createTaskHome();
	const stored = createTask(home.path, writeTaskFile(home.path, taskText));
	assert.equal(stored.status, 0, stored.stderr);
	const file = writeTaskFile(
		home.path,
		applyChange([
			["ref_target: null", "ref_target: release"],
			["name: luna", "name: sol"],
			["dependencies: []", "dependencies: [first, second]"],
		]),
	);

	const result = createTask(home.path, file);

	const unknown = "error.task.dependency.unknown";
	assert.deepEqual(
		listError(result),
		sortError([
			{
				code: "error.task.binding.unknown",
				detail: { file, kind: "llm", binding: "sol" },
			},
			{
				code: "error.repository.branch.unknown",
				detail: { file, repository: "local/api", branch: "release" },
			},
			{
				code: "error.task.name.taken",
				detail: { file, name: "password-reset-endpoint" },
			},
			{ code: unknown, detail: { file, dependency: "first" } },
			{ code: unknown, detail: { file, dependency: "second" } },
		]),
	);
	assert.equal(listTask(home.path, home.id).length, 1);
});

test("edge: prints one error for each property, also with several faults", () => {
	assertError(
		[
			["version: 1", "version: 1\ncolour: red\nsize: 2"],
			["dependencies: []", "dependencies: [a--b, c--d]"],
			["    name: luna", "    name: a_b\n    model: a"],
		],
		[
			[invalid, { property: "colour" }],
			[invalid, { property: "size" }],
			[invalid, { property: "dependencies.0" }],
			[invalid, { property: "dependencies.1" }],
			[invalid, { property: "bindings.llm.name" }],
			[invalid, { property: "bindings.llm.model" }],
		],
	);
});

test("edge: prints every wrong part of the body", () => {
	assertError(
		[
			["# Add the password reset endpoint\n", ""],
			["What exists now, what to build, and what must not change.\n\n", ""],
			["- **fresh-link**: ", "- "],
		],
		[
			[invalid, { property: "title" }],
			[invalid, { property: "requirement" }],
			[invalid, { property: "criterion" }],
		],
	);
});

test("edge: prints a title that would be stored as another one", () => {
	assertError(
		[
			["# Add the password reset endpoint", "Add the endpoint #\n==="],
			["limits_retry: 3", "limits_retry: -1"],
		],
		[
			[invalid, { property: "title" }],
			[invalid, { property: "limits_retry" }],
		],
	);
});

test("edge: compares the keys only when both sides are valid", () => {
	assertError(
		[
			[usedCommand, "  other: node x\n"],
			["limits_retry: 3", "limits_retry: -1"],
		],
		[
			[invalid, { property: "limits_retry" }],
			[unmatched, { key: "used-link" }],
			[unmatched, { key: "other" }],
		],
	);
	assertError(
		[[usedCommand, '  other: ""\n']],
		[[invalid, { property: "verification.other" }]],
	);
	assertError(
		[
			[usedCommand, ""],
			["- **fresh-link**: ", "- "],
		],
		[[invalid, { property: "criterion" }]],
	);
});

test("edge: asks neither the project nor git for a file with a wrong form", () => {
	using home = createTaskHome();
	const file = writeTaskFile(
		home.path,
		applyChange([
			["name: api", "name: web"],
			["limits_retry: 3", "limits_retry: -1"],
		]),
	);

	const result = runAtHome(home.path, [
		"--json",
		"task",
		"create",
		file,
		"--project",
		"other",
	]);

	assert.deepEqual(listError(result), [
		{ code: invalid, detail: { file, property: "limits_retry" } },
	]);
});

test("edge: prints only that a file cannot be read", () => {
	using home = createTaskHome();

	for (const file of [
		join(home.path, "missing.md"),
		writeTaskFile(
			home.path,
			applyChange([["version: 1", 'version: "1 # open\nkind: x # y']]),
		),
	]) {
		const result = createTask(home.path, file);

		assert.deepEqual(listError(result), [
			{ code: "error.task.record.unreadable", detail: { file } },
		]);
	}
});
