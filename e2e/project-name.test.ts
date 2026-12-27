import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { writeText } from "./support/home.ts";
import {
	assertRefused,
	createProject,
	listProject,
	locateProject,
	projectText,
	readProjectRecord,
	writeProjectFile,
} from "./support/project.ts";
import { createInstance } from "./support/remote.ts";

const taken = {
	code: "error.project.name.taken",
	detail: { name: "account-recovery" },
};

const brokenId = "project_01a2a0a9-8db5-7000-8000-000000000001";

const otherId = "project_01a2a0a9-8db5-7000-8000-000000000002";

test("refuses a second project with the same name", () => {
	using home = createInstance();
	const file = writeProjectFile(home.path, projectText);
	assert.equal(createProject(home.path, file).status, 0);
	const idList = listProject(home.path);
	const [id = ""] = idList;
	const record = readProjectRecord(home.path, id);

	const result = createProject(home.path, file);

	assertRefused(result, taken);
	assert.deepEqual(listProject(home.path), idList);
	assert.equal(readProjectRecord(home.path, id), record);
});

test("edge: creates a project next to broken ones", () => {
	using home = createInstance();
	const stored = projectText.replace(
		"version: 1\n",
		`version: 1\nid: ${otherId}\n`,
	);
	const broken = locateProject(home.path, brokenId);
	writeText(join(broken, "record.md"), stored);
	writeText(join(locateProject(home.path, "junk"), "record.md"), "junk\n");
	writeText(join(locateProject(home.path, "empty"), "state.json"), "{}\n");

	const result = createProject(
		home.path,
		writeProjectFile(home.path, projectText),
	);

	assert.equal(result.status, 0, result.stderr);
	assert.equal(listProject(home.path).length, 4);
});

test("edge: finds the name of a record that a person wrote", () => {
	using home = createInstance();
	const text = projectText.replace(
		"version: 1\n",
		`version: 1\nid: ${otherId}\n`,
	);
	writeText(join(locateProject(home.path, otherId), "record.md"), text);

	const result = createProject(
		home.path,
		writeProjectFile(home.path, projectText),
	);

	assertRefused(result, taken);
	assert.deepEqual(listProject(home.path), [otherId]);
});
