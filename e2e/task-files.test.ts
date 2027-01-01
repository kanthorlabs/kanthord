import assert from "node:assert/strict";
import { test } from "node:test";
import { addBranch, locateRemote, projectName } from "./support/bind.ts";
import { runCommand } from "./support/command.ts";
import { readLineList, runAtHome } from "./support/home.ts";
import { readText } from "./support/hook.ts";
import { writeGitShim } from "./support/shim.ts";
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

test("stores ten files and prints them in the order of the command line", async () => {
	await using home = await createTaskHome();
	const fileList = await Promise.all(
		nameList.map((name) => writeNamedFile(home.path, name)),
	);

	const result = await createTaskList(home.path, fileList);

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
	assert.deepEqual(await listTask(home.path, home.id), idList);
	const listed = await mustRunTask(home.path, [
		"list",
		"--project",
		projectName,
	]);
	assert.equal(listed, result.stdout);
});

test("edge: shows that the file argument repeats", async () => {
	const result = await runCommand(["--help"]);

	assert.equal(result.status, 0, result.stderr);
	assert.ok(result.stdout.includes("task create <file>... "), result.stdout);
});

test("edge: asks git once for each address and branch of the command", async () => {
	await using home = await createTaskHome();
	await addBranch(locateRemote(home.path, "api"), "release");
	const release = taskText.replace("ref_target: null", "ref_target: release");
	const fileList = [
		await writeNamedFile(home.path, "first"),
		await writeVariant(home.path, { name: "second", text: release }),
		await writeNamedFile(home.path, "third"),
		await writeVariant(home.path, { name: "fourth", text: release }),
	];
	const { logName, path } = await writeGitShim(home.path);

	const result = await runAtHome(
		home.path,
		["--json", "task", "create", ...fileList, "--project", projectName],
		{ environment: { PATH: path } },
	);

	assert.equal(result.status, 0, result.stderr);
	const lineList = (await readText(home.path, logName)).trim().split("\n");
	assert.deepEqual(lineList.map((line) => line.split(" ").at(-1)).sort(), [
		"refs/heads/main",
		"refs/heads/release",
	]);
});

test("edge: prints one line of text for each file without --json", async () => {
	await using home = await createTaskHome();
	const fileList = await Promise.all(
		["first", "second"].map((name) => writeNamedFile(home.path, name)),
	);

	const result = await runAtHome(home.path, [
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

test("edge: refuses a later argument with a wrong form", async () => {
	await using home = await createTaskHome();
	const file = await writeNamedFile(home.path, "first");

	const result = await createTaskList(home.path, [file, "file://second.md"]);

	assert.equal(result.status, 2, result.stderr);
	assert.equal(result.stdout, "");
	const failure = JSON.parse(result.stderr);
	assert.equal(failure.code, "error.cli.argument.invalid", result.stderr);
	assert.deepEqual(failure.detail, { argument: "file" }, result.stderr);
	assert.deepEqual(await listTask(home.path, home.id), []);
});

test("edge: needs at least one file", async () => {
	await using home = await createTaskHome();

	const result = await createTaskList(home.path, []);

	assert.equal(result.status, 2, result.stderr);
	const failure = JSON.parse(result.stderr);
	assert.equal(failure.code, "error.cli.argument.missing", result.stderr);
	assert.deepEqual(failure.detail, { argument: "file" }, result.stderr);
});
