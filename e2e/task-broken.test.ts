import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { projectName } from "./support/bind.ts";
import { removePath } from "./support/file.ts";
import { readLineList, writeText } from "./support/home.ts";
import { locateProject } from "./support/project.ts";
import { readRefusal } from "./support/remote.ts";
import {
	changeFile,
	createTaskHome,
	locateTask,
	mustCreateTask,
	mustRunTask,
	readTaskFile,
	runTask,
} from "./support/task.ts";

type Home = ReturnType<typeof createTaskHome>;

type Expected = { id: string; file: string; property?: string };

type Change = { from: string; to: string; property: string };

const otherProjectId = "project_01a2a0a9-8db5-7000-8000-000000000001";

const bareTaskId = "task_01a2a0a9-8db5-7000-8000-000000000009";

const unreadable = "error.task.record.unreadable";

const invalid = "error.task.record.invalid";

const create = (home: Home, name: string) => {
	const task = mustCreateTask(home.path, { name, project: projectName });
	return { ...task, folder: locateTask(home, task.id) };
};

const assertBroken = (home: Home, { id, file, property }: Expected) => {
	const code = property === undefined ? unreadable : invalid;
	const detail: Record<string, string> = { file };
	if (property !== undefined) detail.property = property;

	const output = mustRunTask(home.path, ["list"]);
	const line = readLineList(output).find(
		(entry) => entry.error?.detail.file === file,
	);
	assert.deepEqual(Object.keys(line ?? {}), ["error"], output);
	assert.deepEqual(Object.keys(line.error), ["code", "message", "detail"]);
	assert.equal(line.error.code, code, output);
	assert.deepEqual(line.error.detail, detail, output);
	const shown = runTask(home.path, ["get", id]);
	readRefusal(shown, { code, detail, status: 1 });
};

const assertChanged = (name: string, changeList: Change[]) => {
	using home = createTaskHome();
	const task = create(home, "reset-table");
	const file = join(task.folder, name);
	const text = readTaskFile(task.folder, name);
	for (const { from, to, property } of changeList) {
		writeText(file, text);
		changeFile(file, { from, to });
		assertBroken(home, { id: task.id, file, property });
	}
};

test("lists each broken task as one line next to a valid one", async () => {
	using home = createTaskHome();
	const wrong = create(home, "wrong-record");
	const foreign = create(home, "foreign");
	const stateless = create(home, "stateless");
	const garbled = create(home, "garbled");
	const extra = create(home, "extra");
	const valid = create(home, "valid");
	const bare = join(locateTask(home, bareTaskId), "state.json");
	writeText(bare, "{}");
	changeFile(join(wrong.folder, "record.md"), {
		from: "limits_retry: 3",
		to: "limits_retry: -1",
	});
	changeFile(join(foreign.folder, "record.md"), {
		from: home.id,
		to: otherProjectId,
	});
	await removePath(join(stateless.folder, "state.json"));
	writeText(join(garbled.folder, "state.json"), "{");
	changeFile(join(extra.folder, "state.json"), {
		from: "{",
		to: '{ "colour": 1,',
	});
	const caseList = [
		{
			task: wrong,
			code: invalid,
			name: "record.md",
			property: "limits_retry",
		},
		{ task: foreign, code: invalid, name: "record.md", property: "project_id" },
		{ task: stateless, code: unreadable, name: "state.json" },
		{ task: garbled, code: unreadable, name: "state.json" },
		{ task: extra, code: invalid, name: "state.json", property: "colour" },
	];

	const output = mustRunTask(home.path, ["list"]);
	const filtered = mustRunTask(home.path, ["list", "--status", "pending"]);
	const paused = mustRunTask(home.path, ["list", "--status", "paused"]);

	const lineList = readLineList(output);
	assert.equal(lineList.length, 6, output);
	assert.equal(filtered, output);
	assert.deepEqual(readLineList(paused), lineList.slice(0, 5));
	for (const [index, { task, code, name, property }] of caseList.entries()) {
		const file = join(task.folder, name);
		const detail: Record<string, string> = { file };
		if (property !== undefined) detail.property = property;
		const { error } = lineList[index];
		assert.equal(error.code, code, output);
		assert.deepEqual(error.detail, detail, output);
		const shown = runTask(home.path, ["get", task.id]);
		readRefusal(shown, { code, detail, status: 1 });
	}
	assert.equal(lineList[5].id, valid.id, output);
	const named = mustRunTask(home.path, ["get", `${projectName}/valid`]);
	assert.equal(named, valid.line);
	readRefusal(runTask(home.path, ["get", bareTaskId]), {
		code: "error.store.task.unknown",
		detail: { task: bareTaskId },
		status: 1,
	});
});

test("edge: cannot read a record without frontmatter or with wrong YAML", () => {
	using home = createTaskHome();
	const task = create(home, "reset-table");
	const file = join(task.folder, "record.md");
	const record = readTaskFile(task.folder, "record.md");

	for (const text of [
		"",
		"# Title\n",
		record.replace("version: 1", 'version: "1'),
		record.replace("version: 1", "version: 1\nversion: 1"),
	]) {
		writeText(file, text);

		assertBroken(home, { id: task.id, file });
	}
});

test("edge: cannot read a state that is no JSON object", () => {
	using home = createTaskHome();
	const task = create(home, "reset-table");
	const file = join(task.folder, "state.json");

	for (const text of ["", "[]\n", "null\n", "1\n", '"pending"\n']) {
		writeText(file, text);

		assertBroken(home, { id: task.id, file });
	}
});

test("edge: names the property of a record that is wrong", () => {
	assertChanged("record.md", [
		{ from: "version: 1", to: "version: 2", property: "version" },
		{ from: "id: task_", to: "id: job_", property: "id" },
		{ from: "version: 1", to: "version: 1\ncolour: red", property: "colour" },
		{
			from: "ref_target: main",
			to: "ref_target: null",
			property: "bindings.repository.ref_target",
		},
		{ from: "labels: {}\n", to: "", property: "labels" },
		{ from: "# Add the password reset endpoint", to: "", property: "title" },
		{ from: "## Requirement", to: "## Goal", property: "requirement" },
		{ from: "- **used-link**: ", to: "- ", property: "criterion" },
	]);
});

test("edge: names the property of a state that is wrong", () => {
	assertChanged("state.json", [
		{ from: '"pending"', to: '"done"', property: "status" },
		{
			from: '"worker_id": null',
			to: '"worker_id": "A_b"',
			property: "worker_id",
		},
		{
			from: '"execution_id": null',
			to: '"execution_id": "execution_1"',
			property: "execution_id",
		},
		{ from: '"used_time": 0', to: '"used_time": "0"', property: "used_time" },
		{
			from: '"used_retry": 0',
			to: '"used_retry": null',
			property: "used_retry",
		},
		{ from: '"available_at"', to: '"ready_at"', property: "available_at" },
		{ from: '"updated_at"', to: '"changed_at"', property: "updated_at" },
	]);
});

test("edge: refuses a dependency that cannot be found", async () => {
	using home = createTaskHome();
	const table = create(home, "reset-table");
	const endpoint = create(home, "reset-endpoint");
	const file = join(endpoint.folder, "record.md");
	const found = { id: endpoint.id, file, property: "dependencies" };

	changeFile(file, {
		from: "dependencies: []",
		to: "dependencies: [reset-table]",
	});
	writeText(join(table.folder, "state.json"), "{");
	assertBroken(home, found);

	await removePath(table.folder);
	assertBroken(home, found);
});

test("edge: does not find a broken task by its name", () => {
	using home = createTaskHome();
	const task = create(home, "reset-table");
	writeText(join(task.folder, "state.json"), "{");
	const given = `${projectName}/reset-table`;

	const result = runTask(home.path, ["get", given]);

	readRefusal(result, {
		code: "error.store.task.unknown",
		detail: { task: given },
		status: 1,
	});
});

test("edge: names the error of the project of a task", () => {
	using home = createTaskHome();
	const task = create(home, "reset-table");
	const file = join(locateProject(home.path, home.id), "state.json");
	writeText(file, "junk");

	const result = runTask(home.path, ["get", task.id]);

	readRefusal(result, {
		code: "error.project.record.unreadable",
		detail: { file },
		status: 1,
	});
});
