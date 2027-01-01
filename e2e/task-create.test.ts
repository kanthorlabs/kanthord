import assert from "node:assert/strict";
import { test } from "node:test";
import { addBranch, locateRemote, projectName } from "./support/bind.ts";
import { runAtHome } from "./support/home.ts";
import { mustChangeProject } from "./support/project-change.ts";
import { listFile } from "./support/remote.ts";
import {
	createTask,
	createTaskHome,
	listTask,
	locateTask,
	readTaskFile,
	storedProjectId,
	storedTaskId,
	storedTaskText,
	taskText,
	writeTaskFile,
} from "./support/task.ts";

const uuidStart = "task_".length;

const plainRequirement =
	"What exists now, what to build, and what must not change.";

const create = async (home: string, text: string) => {
	const result = await createTask(home, await writeTaskFile(home, text));
	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stderr, "");
	return JSON.parse(result.stdout);
};

test("stores the two files of a task as pending and prints it", async () => {
	await using home = await createTaskHome();
	const before = Date.now();
	const file = await writeTaskFile(home.path, taskText);

	const result = await createTask(home.path, file);

	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stderr, "");
	const [id = "", ...otherList] = await listTask(home.path, home.id);
	assert.deepEqual(otherList, []);
	assert.ok(id.startsWith("task_"), id);
	assert.equal(id.slice(uuidStart).length, 36);
	assert.equal(id.charAt(uuidStart + 14), "7");
	const folder = locateTask(home, id);
	assert.deepEqual(await listFile(folder), ["record.md", "state.json"]);
	const state = JSON.parse(await readTaskFile(folder, "state.json"));
	assert.ok(state.updated_at >= before && state.updated_at <= Date.now());
	assert.equal(
		await readTaskFile(folder, "state.json"),
		`{
  "status": "pending",
  "worker_id": null,
  "execution_id": null,
  "used_time": 0,
  "used_retry": 0,
  "available_at": ${state.updated_at},
  "updated_at": ${state.updated_at}
}
`,
	);
	assert.equal(
		await readTaskFile(folder, "record.md"),
		storedTaskText.replace(storedTaskId, id).replace(storedProjectId, home.id),
	);
	const printed = {
		version: 1,
		id,
		project_id: home.id,
		name: "password-reset-endpoint",
		kind: "coding",
		labels: {},
		dependencies: [],
		bindings: {
			repository: { name: "api", ref_target: "main" },
			llm: { name: "luna" },
		},
		limits_time: "60m",
		limits_retry: 3,
		coding: { type: "feat" },
		verification: {
			"fresh-link": "node --test e2e/reset-fresh.test.ts",
			"used-link": "node --test e2e/reset-used.test.ts",
		},
		title: "Add the password reset endpoint",
		requirement: plainRequirement,
		criterion: {
			"fresh-link": "A fresh link changes the password.",
			"used-link": "A used link is refused with 410.",
		},
		state,
		waiting: [{ reason: "project_stopped" }],
	};
	assert.equal(result.stdout, `${JSON.stringify(printed)}\n`);
});

test("edge: keeps a heading in a code fence and a heading of level 3 as text", async () => {
	await using home = await createTaskHome();
	const requirement = [
		"### Scope",
		"",
		"```markdown",
		"# Not a title",
		"## Criterion",
		"- **not**: a criterion",
		"```",
	].join("\n");

	const task = await create(
		home.path,
		taskText.replace(plainRequirement, `\n\n${requirement}\n\n`),
	);

	assert.equal(task.requirement, requirement);
	assert.deepEqual(Object.keys(task.criterion), ["fresh-link", "used-link"]);
	const folder = locateTask(home, task.id);
	const record = await readTaskFile(folder, "record.md");
	assert.ok(
		record.includes(`## Requirement\n\n${requirement}\n\n## Criterion\n\n`),
		record,
	);
});

test("edge: stores the Criterion list in the order of the file", async () => {
	await using home = await createTaskHome();
	const text = taskText
		.replace("- **used-link**:", "- **1**:")
		.replace("  used-link:", '  "1":');

	const task = await create(home.path, text);

	const folder = locateTask(home, task.id);
	const record = await readTaskFile(folder, "record.md");
	assert.ok(
		record.endsWith(
			"- **fresh-link**: A fresh link changes the password.\n- **1**: A used link is refused with 410.\n",
		),
		record,
	);
});

test("edge: stores a branch, labels and a dependency list of the file", async () => {
	await using home = await createTaskHome();
	await addBranch(locateRemote(home.path, "api"), "release");
	const text = taskText
		.replace("ref_target: null", "ref_target: release")
		.replace("labels: {}", 'labels: { os: linux, year: "2026" }')
		.replace("limits_time: 60m", "limits_time: 2h")
		.replace("limits_retry: 3", "limits_retry: 0");

	const task = await create(home.path, text);

	assert.equal(task.bindings.repository.ref_target, "release");
	assert.deepEqual(task.labels, { os: "linux", year: "2026" });
	assert.equal(task.limits_time, "2h");
	assert.equal(task.limits_retry, 0);
});

test("edge: prints an empty waiting for a started project", async () => {
	await using home = await createTaskHome();
	await mustChangeProject(home.path, "start");

	const task = await create(home.path, taskText);

	assert.deepEqual(task.waiting, []);
});

test("edge: prints text for a person without --json", async () => {
	await using home = await createTaskHome();
	const file = await writeTaskFile(home.path, taskText);

	const result = await runAtHome(home.path, [
		"task",
		"create",
		file,
		"--project",
		projectName,
	]);

	assert.equal(result.status, 0, result.stderr);
	assert.ok(result.stdout.includes("password-reset-endpoint"), result.stdout);
});
