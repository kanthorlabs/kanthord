import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, readFileSync } from "node:fs";
import { delimiter, join } from "node:path";
import { test } from "node:test";
import { addBranch, locateRemote, projectName } from "./support/bind.ts";
import { runCommand } from "./support/command.ts";
import { readLineList, runAtHome, writeText } from "./support/home.ts";
import { childLimit } from "./support/limit.ts";
import {
	createTaskHome,
	createTaskList,
	listTask,
	mustRunTask,
	taskText,
	writeNamedFile,
	writeVariant,
} from "./support/task.ts";

const nameList = [
	"kilo",
	"bravo",
	"juliet",
	"alpha",
	"india",
	"charlie",
	"hotel",
	"delta",
	"golf",
	"echo",
];

const writeShim = (home: string) => {
	const found = spawnSync("sh", ["-c", "command -v git"], {
		encoding: "utf8",
		timeout: childLimit,
	});
	assert.equal(found.status, 0, found.stderr);
	const folder = join(home, "shim");
	const log = join(home, "git.log");
	const shim = join(folder, "git");
	writeText(
		shim,
		`#!/bin/sh\necho "$@" >> "${log}"\nexec "${found.stdout.trim()}" "$@"\n`,
	);
	chmodSync(shim, 0o755);
	return { log, path: `${folder}${delimiter}${process.env.PATH}` };
};

test("stores ten files and prints them in the order of the command line", () => {
	using home = createTaskHome();
	const fileList = nameList.map((name) => writeNamedFile(home.path, name));

	const result = createTaskList(home.path, fileList);

	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stderr, "");
	const taskList = readLineList(result.stdout);
	assert.deepEqual(
		taskList.map(({ name }) => name),
		nameList,
	);
	const idList = taskList.map(({ id }) => id);
	assert.equal(new Set(idList).size, nameList.length);
	assert.deepEqual(idList, idList.toSorted());
	assert.deepEqual(listTask(home.path, home.id), idList);
	const listed = mustRunTask(home.path, ["list", "--project", projectName]);
	assert.equal(listed, result.stdout);
});

test("edge: shows that the file argument repeats", () => {
	const result = runCommand(["--help"]);

	assert.equal(result.status, 0, result.stderr);
	assert.ok(result.stdout.includes("task create <file>... "), result.stdout);
});

test("edge: asks git once for each address and branch of the command", () => {
	using home = createTaskHome();
	addBranch(locateRemote(home.path, "api"), "release");
	const release = taskText.replace("ref_target: null", "ref_target: release");
	const fileList = [
		writeNamedFile(home.path, "first"),
		writeVariant(home.path, { name: "second", text: release }),
		writeNamedFile(home.path, "third"),
		writeVariant(home.path, { name: "fourth", text: release }),
	];
	const { log, path } = writeShim(home.path);

	const result = runAtHome(
		home.path,
		["--json", "task", "create", ...fileList, "--project", projectName],
		{ environment: { PATH: path } },
	);

	assert.equal(result.status, 0, result.stderr);
	const lineList = readFileSync(log, "utf8").trim().split("\n");
	assert.deepEqual(lineList.map((line) => line.split(" ").at(-1)).sort(), [
		"refs/heads/main",
		"refs/heads/release",
	]);
});

test("edge: prints one line of text for each file without --json", () => {
	using home = createTaskHome();
	const fileList = ["first", "second"].map((name) =>
		writeNamedFile(home.path, name),
	);

	const result = runAtHome(home.path, [
		"task",
		"create",
		...fileList,
		"--project",
		projectName,
	]);

	assert.equal(result.status, 0, result.stderr);
	const lineList = result.stdout.trimEnd().split("\n");
	assert.equal(lineList.length, 2, result.stdout);
	assert.ok(lineList[0]?.startsWith("first "), result.stdout);
	assert.ok(lineList[1]?.startsWith("second "), result.stdout);
});

test("edge: refuses a later argument with a wrong form", () => {
	using home = createTaskHome();
	const file = writeNamedFile(home.path, "first");

	const result = createTaskList(home.path, [file, "file://second.md"]);

	assert.equal(result.status, 2, result.stderr);
	assert.equal(result.stdout, "");
	const failure = JSON.parse(result.stderr);
	assert.equal(failure.code, "error.cli.argument.invalid", result.stderr);
	assert.deepEqual(failure.detail, { argument: "file" }, result.stderr);
	assert.deepEqual(listTask(home.path, home.id), []);
});

test("edge: needs at least one file", () => {
	using home = createTaskHome();

	const result = createTaskList(home.path, []);

	assert.equal(result.status, 2, result.stderr);
	const failure = JSON.parse(result.stderr);
	assert.equal(failure.code, "error.cli.argument.missing", result.stderr);
	assert.deepEqual(failure.detail, { argument: "file" }, result.stderr);
});
