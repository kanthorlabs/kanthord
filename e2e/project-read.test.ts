import assert from "node:assert/strict";
import { test } from "node:test";
import { readLineList, runAtHome } from "./support/home.ts";
import {
	createProject,
	projectText,
	writeProjectFile,
} from "./support/project.ts";
import {
	epicState,
	renderStoredRecord,
	showProject,
	showProjectList,
	writeStoredProject,
} from "./support/project-store.ts";
import { createInstance } from "./support/remote.ts";

const firstId = "project_01a2a0a9-8db5-7000-8000-000000000001";

const secondId = "project_01a2a0a9-8db5-7000-8000-000000000002";

const create = (home: string, text: string) => {
	const result = createProject(home, writeProjectFile(home, text));
	assert.equal(result.status, 0, result.stderr);
	return result.stdout;
};

test("shows a project by its id and by its name as project create printed it", () => {
	using home = createInstance();
	const empty = showProjectList(home.path);
	assert.equal(empty.status, 0, empty.stderr);
	assert.equal(empty.stdout, "");
	assert.equal(empty.stderr, "");
	const first = create(home.path, projectText);
	const second = create(
		home.path,
		projectText.replace("name: account-recovery", 'name: "2026"'),
	);

	const caseList = [first, second].flatMap((printed) => {
		const { id, name } = JSON.parse(printed);
		return [
			{ project: id, printed },
			{ project: name, printed },
		];
	});
	for (const { project, printed } of caseList) {
		const result = showProject(home.path, project);

		assert.equal(result.status, 0, result.stderr);
		assert.equal(result.stderr, "");
		assert.equal(result.stdout, printed);
	}
	const listed = showProjectList(home.path);
	assert.equal(listed.status, 0, listed.stderr);
	assert.equal(listed.stderr, "");
	assert.equal(listed.stdout, `${first}${second}`);
});

test("edge: sorts the projects by id and not by name", () => {
	using home = createInstance();
	for (const [id, name] of [
		[secondId, "alpha"],
		[firstId, "beta"],
	] as const) {
		const record = renderStoredRecord(id, name);
		writeStoredProject(home.path, id, { record, state: epicState });
	}

	const result = showProjectList(home.path);

	assert.equal(result.status, 0, result.stderr);
	const idList = readLineList(result.stdout).map(({ id }) => id);
	assert.deepEqual(idList, [firstId, secondId]);
});

test("edge: prints text for a person without --json", () => {
	using home = createInstance();
	create(home.path, projectText);
	writeStoredProject(home.path, firstId, { record: "junk\n" });

	const listed = runAtHome(home.path, ["project", "list"]);
	const shown = runAtHome(home.path, ["project", "get", "account-recovery"]);

	assert.equal(listed.status, 0, listed.stderr);
	assert.ok(listed.stdout.includes("account-recovery"), listed.stdout);
	assert.ok(
		listed.stdout.includes("error.project.record.unreadable"),
		listed.stdout,
	);
	assert.equal(shown.status, 0, shown.stderr);
	assert.ok(shown.stdout.includes("account-recovery"), shown.stdout);
});
