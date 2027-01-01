import assert from "node:assert/strict";
import { test } from "node:test";
import { assertRefused } from "./support/project.ts";
import {
	createTask,
	createTaskHome,
	listTask,
	locateTask,
	readTaskFile,
	taskText,
	writeTaskFile,
} from "./support/task.ts";

const code = "error.task.comment.inline";

const findLine = (text: string, part: string) =>
	text.split("\n").findIndex((line) => line.includes(part)) + 1;

test("accepts a comment on a line of its own and does not store it", async () => {
	await using home = await createTaskHome();
	const text = taskText
		.replace("version: 1\n", "# first\nversion: 1\n")
		.replace("  llm:\n", "  llm:\n      # indented\n")
		.replace("verification:\n", "verification:\n  # inside a map\n");
	const file = await writeTaskFile(home.path, text);

	const result = await createTask(home.path, file);

	assert.equal(result.status, 0, result.stderr);
	const { id } = JSON.parse(result.stdout);
	const record = await readTaskFile(locateTask(home, id), "record.md");
	const [, frontmatter = ""] = record.split("---\n");
	assert.ok(!frontmatter.includes("#"), record);
});

test("edge: refuses a comment after a value and one after a key without a value", async () => {
	await using home = await createTaskHome();

	for (const [from, to] of [
		["version: 1", "version: 1 # one"],
		["kind: coding", "kind: coding\t# tab"],
		["kind: coding", "\t# after a tab\nkind: coding"],
		["bindings:", "bindings: # none"],
		["labels: {}", "labels: {} # none"],
		["labels: {}", "labels: { # open\n  }"],
		["dependencies: []", "dependencies: [ # open\n  ]"],
		["limits_retry: 3", 'limits_retry: 3\nlabels2: "a\n  b" # x'],
		["  fresh-link: node", "  fresh-link: | # block\n    node"],
	] as const) {
		assert.ok(taskText.includes(from), from);
		const text = taskText.replace(from, () => to);
		const file = await writeTaskFile(home.path, text);
		const line = findLine(text, to.includes("\t#") ? "\t#" : " # ");

		const result = await createTask(home.path, file);

		assert.equal(result.status, 1, `${text}${result.stdout}`);
		const comment = result.stderr
			.split("\n")
			.filter((output) => output !== "")
			.map((output) => JSON.parse(output))
			.filter((failure) => failure.code === code);
		assert.deepEqual(
			comment.map(({ detail }) => detail),
			[{ file, line }],
			`${text}${result.stderr}`,
		);
	}
	assert.deepEqual(await listTask(home.path, home.id), []);
});

test("edge: names the line of the comment in the file", async () => {
	await using home = await createTaskHome();
	const file = await writeTaskFile(
		home.path,
		taskText.replace("version: 1", "version: 1 # one"),
	);

	const result = await createTask(home.path, file);

	assertRefused(result, { code, detail: { file, line: 2 } });
});

test("edge: stores a command with a # that is not a comment", async () => {
	await using home = await createTaskHome();
	const text = taskText
		.replace("node --test e2e/reset-fresh.test.ts", "node x#12")
		.replace("node --test e2e/reset-used.test.ts", '"node x #12"');
	const file = await writeTaskFile(home.path, text);

	const result = await createTask(home.path, file);

	assert.equal(result.status, 0, result.stderr);
	assert.deepEqual(JSON.parse(result.stdout).verification, {
		"fresh-link": "node x#12",
		"used-link": "node x #12",
	});
});
