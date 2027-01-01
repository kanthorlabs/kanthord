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

test("refuses a second project with the same name", async () => {
	await using home = await createInstance();
	const file = await writeProjectFile(home.path, projectText);
	assert.equal((await createProject(home.path, file)).status, 0);
	const idList = await listProject(home.path);
	const [id = ""] = idList;
	const record = await readProjectRecord(home.path, id);

	const result = await createProject(home.path, file);

	assertRefused(result, taken);
	assert.deepEqual(await listProject(home.path), idList);
	assert.equal(await readProjectRecord(home.path, id), record);
});

test("edge: creates a project next to broken ones", async () => {
	await using home = await createInstance();
	const stored = projectText.replace(
		"version: 1\n",
		`version: 1\nid: ${otherId}\n`,
	);
	const broken = locateProject(home.path, brokenId);
	await writeText(join(broken, "record.md"), stored);
	await writeText(
		join(locateProject(home.path, "junk"), "record.md"),
		"junk\n",
	);
	await writeText(
		join(locateProject(home.path, "empty"), "state.json"),
		"{}\n",
	);

	const result = await createProject(
		home.path,
		await writeProjectFile(home.path, projectText),
	);

	assert.equal(result.status, 0, result.stderr);
	assert.equal((await listProject(home.path)).length, 4);
});

test("edge: finds the name of a record that a person wrote", async () => {
	await using home = await createInstance();
	const text = projectText.replace(
		"version: 1\n",
		`version: 1\nid: ${otherId}\n`,
	);
	await writeText(join(locateProject(home.path, otherId), "record.md"), text);

	const result = await createProject(
		home.path,
		await writeProjectFile(home.path, projectText),
	);

	assertRefused(result, taken);
	assert.deepEqual(await listProject(home.path), [otherId]);
});
