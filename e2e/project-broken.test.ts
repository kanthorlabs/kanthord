import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { readLineList, writeText } from "./support/home.ts";
import { locateProject } from "./support/project.ts";
import {
	epicId,
	epicRecord,
	epicState,
	renderStoredRecord,
	showProject,
	showProjectList,
	writeStoredProject,
} from "./support/project-store.ts";
import { createInstance, readRefusal } from "./support/remote.ts";

type Broken = {
	record?: string;
	state: string | undefined;
	file: "record.md" | "state.json";
	property?: string;
};

type Change = { from: string; to: string; property: string };

const unreadable = "error.project.record.unreadable";

const invalid = "error.project.record.invalid";

const unknown = "error.store.project.unknown";

const brokenId = "project_01a2a0a9-8db5-7000-8000-000000000001";

const brokenRecord = renderStoredRecord(brokenId, "broken");

const twice = epicState.replace(
	'"llm": [',
	'"llm": [\n      { "name": "sonnet", "model": "a/b:low" },',
);

const assertBroken = async (broken: Broken) => {
	await using home = await createInstance();
	const { record = brokenRecord, state, property } = broken;
	await writeStoredProject(home.path, epicId, {
		record: epicRecord,
		state: epicState,
	});
	await writeStoredProject(home.path, brokenId, { record, state });
	const file = join(locateProject(home.path, brokenId), broken.file);
	const code = property === undefined ? unreadable : invalid;
	const detail: Record<string, string> = { file };
	if (property !== undefined) detail.property = property;

	const listed = await showProjectList(home.path);
	const shown = await showProject(home.path, brokenId);
	const valid = await showProject(home.path, "skeleton");
	const named = await showProject(home.path, "broken");

	assert.equal(listed.status, 0, listed.stderr);
	assert.equal(listed.stderr, "");
	const [line, other, ...restList] = readLineList(listed.stdout);
	assert.deepEqual(restList, []);
	assert.deepEqual(Object.keys(line), ["error"], listed.stdout);
	assert.deepEqual(Object.keys(line.error), ["code", "message", "detail"]);
	assert.equal(line.error.code, code, listed.stdout);
	assert.deepEqual(line.error.detail, detail, listed.stdout);
	assert.equal(other.id, epicId);
	readRefusal(shown, { code, detail, status: 1 });
	assert.equal(valid.status, 0, valid.stderr);
	assert.equal(JSON.parse(valid.stdout).id, epicId);
	readRefusal(named, {
		code: unknown,
		detail: { project: "broken" },
		status: 1,
	});
};

const assertState = async (changeList: Change[]) => {
	for (const { from, to, property } of changeList) {
		assert.ok(epicState.includes(from), from);
		const state = epicState.replace(from, () => to);
		await assertBroken({ state, file: "state.json", property });
	}
};

test("lists each broken project as one line next to a valid one", async () => {
	await using home = await createInstance();
	const idList = [1, 2, 3, 4].map(
		(number) => `project_01a2a0a9-8db5-7000-8000-00000000000${number}`,
	);
	const [wrong = "", repeated = "", stateless = "", garbled = ""] = idList;
	const stateById = {
		[wrong]: epicState.replace('"started"', '"paused"'),
		[repeated]: twice,
		[stateless]: undefined,
		[garbled]: "{",
	};
	for (const [index, id] of idList.entries()) {
		const record = renderStoredRecord(id, `broken-${index}`);
		await writeStoredProject(home.path, id, { record, state: stateById[id] });
	}
	await writeStoredProject(home.path, epicId, {
		record: epicRecord,
		state: epicState,
	});
	const bare = "project_01a2a0a9-8db5-7000-8000-000000000005";
	await writeStoredProject(home.path, bare, { state: epicState });
	const caseList = [
		{ id: wrong, code: invalid, property: "status" },
		{ id: repeated, code: invalid, property: "bindings.llm.1.name" },
		{ id: stateless, code: unreadable, property: undefined },
		{ id: garbled, code: unreadable, property: undefined },
	];

	const listed = await showProjectList(home.path);

	assert.equal(listed.status, 0, listed.stderr);
	const lineList = readLineList(listed.stdout);
	assert.equal(lineList.length, 5, listed.stdout);
	for (const [index, { id, code, property }] of caseList.entries()) {
		const file = join(locateProject(home.path, id), "state.json");
		const detail: Record<string, string> = { file };
		if (property !== undefined) detail.property = property;
		const { error } = lineList[index];
		assert.equal(error.code, code, listed.stdout);
		assert.deepEqual(error.detail, detail, listed.stdout);
		const shown = await showProject(home.path, id);
		readRefusal(shown, { code, detail, status: 1 });
	}
	assert.equal(lineList[4].id, epicId);
	readRefusal(await showProject(home.path, bare), {
		code: unknown,
		detail: { project: bare },
		status: 1,
	});
	const valid = await showProject(home.path, "skeleton");
	assert.equal(valid.status, 0, valid.stderr);
});

test("edge: cannot read a record without frontmatter or with wrong YAML", async () => {
	for (const record of [
		"",
		"# Skeleton\n",
		brokenRecord.replace("version: 1", 'version: "1'),
		brokenRecord.replace("version: 1", "version: 1\nversion: 1"),
	]) {
		await assertBroken({ record, state: epicState, file: "record.md" });
	}
});

test("edge: cannot read a state that is no JSON object", async () => {
	for (const state of ["", "[]\n", "null\n", "1\n", '"started"\n']) {
		await assertBroken({ state, file: "state.json" });
	}
});

test("edge: names the property of a record that is wrong", async () => {
	const caseList = [
		{ from: "version: 1", to: "version: 2", property: "version" },
		{ from: brokenId, to: epicId, property: "id" },
		{ from: `id: ${brokenId}\n`, to: "", property: "id" },
		{ from: "name: broken", to: "name: a--b", property: "name" },
		{ from: "name: broken", to: "name: 2026", property: "name" },
		{ from: "version: 1", to: "version: 1\ncolour: red", property: "colour" },
		{ from: "# Skeleton\n", to: "", property: "title" },
		{ from: "## Objective", to: "## Goal", property: "objective" },
		{ from: "## Key Results", to: "## Notes", property: "objective" },
		{ from: "- A commit", to: "- [ ] A commit", property: "key_results" },
	];
	for (const { from, to, property } of caseList) {
		assert.ok(brokenRecord.includes(from), from);
		const record = brokenRecord.replace(from, () => to);
		await assertBroken({
			record,
			state: epicState,
			file: "record.md",
			property,
		});
	}
});

test("edge: names the property of a state that is wrong", async () => {
	const updated = '"updated_at": 1798210783355';

	await assertState([
		{ from: updated, to: '"updated_at": "now"', property: "updated_at" },
		{ from: updated, to: `${updated}, "colour": 1`, property: "colour" },
		{ from: '"llm": [', to: '"git": [], "llm": [', property: "bindings.git" },
		{
			from: '"name": "kanthord"',
			to: '"name": "a--b"',
			property: "bindings.repository.0.name",
		},
		{
			from: '"repository": "kanthorlabs/kanthord"',
			to: '"repository": "kanthord"',
			property: "bindings.repository.0.repository",
		},
		{
			from: '"ref_base": "main"',
			to: '"ref_base": "a..b"',
			property: "bindings.repository.0.ref_base",
		},
		{
			from: '"pnpm install --frozen-lockfile"',
			to: '"pnpm install\\n"',
			property: "bindings.repository.0.setup.0",
		},
		{
			from: '"node --run check"',
			to: '""',
			property: "bindings.repository.0.regression.check",
		},
		{
			from: '"check":',
			to: '"Check":',
			property: "bindings.repository.0.regression.Check",
		},
		{
			from: '"ref_base": "main",',
			to: "",
			property: "bindings.repository.0.ref_base",
		},
		{
			from: '"name": "sonnet",',
			to: '"name": "sonnet", "key": 1,',
			property: "bindings.llm.0.key",
		},
	]);
});

test("edge: refuses a model that lacks a part", async () => {
	const model = '"anthropic/claude-sonnet-5-6:high"';
	const property = "bindings.llm.0.model";
	const changeList = [
		'"claude:high"',
		'"/claude:high"',
		'"anthropic/:high"',
		'"anthropic/claude"',
		'"anthropic/claude:huge"',
	].map((to) => ({ from: model, to, property }));

	await assertState(changeList);
});

test("edge: refuses a repository binding name that comes twice", async () => {
	const value = JSON.parse(epicState);
	const [binding] = value.bindings.repository;
	value.bindings.repository.push(binding);

	await assertBroken({
		state: JSON.stringify(value),
		file: "state.json",
		property: "bindings.repository.1.name",
	});
});

test("edge: shows a project next to a task that cannot be read", async () => {
	await using home = await createInstance();
	await writeStoredProject(home.path, epicId, {
		record: epicRecord,
		state: epicState,
	});
	const folder = locateProject(home.path, epicId);
	const file = join(folder, "task", "junk", "record.md");
	await writeText(file, "junk\n");

	const result = await showProject(home.path, epicId);

	assert.equal(result.status, 0, result.stderr);
	const { id, tasks } = JSON.parse(result.stdout);
	assert.equal(id, epicId);
	assert.equal(tasks.length, 1, result.stdout);
	assert.equal(tasks[0].error.code, "error.task.record.unreadable");
	assert.deepEqual(tasks[0].error.detail, { file });
});
