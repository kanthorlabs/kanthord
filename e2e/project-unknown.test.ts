import assert from "node:assert/strict";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import {
	locateConfig,
	runAtHome,
	writeConfig,
	writeText,
} from "./support/home.ts";
import {
	epicId,
	epicRecord,
	epicState,
	showProject,
	showProjectList,
	writeStoredProject,
} from "./support/project-store.ts";
import { createInstance, readRefusal } from "./support/remote.ts";

const unknown = "error.store.project.unknown";

const absentId = "project_01a2a0a9-8db5-7000-8000-000000000009";

const createStore = async () => {
	const home = await createInstance();
	await writeStoredProject(home.path, epicId, {
		record: epicRecord,
		state: epicState,
	});
	return home;
};

const assertUnknown = async (home: string, project: string) => {
	readRefusal(await showProject(home, project), {
		code: unknown,
		detail: { project },
		status: 1,
	});
};

test("refuses an id and a name without a project", async () => {
	await using home = await createStore();

	await assertUnknown(home.path, absentId);
	await assertUnknown(home.path, "account-recovery");
});

test("edge: does not know a project in an empty store", async () => {
	await using home = await createInstance();

	await assertUnknown(home.path, absentId);
	await assertUnknown(home.path, "2026");
});

test("edge: does not know an id in another case", async () => {
	await using home = await createStore();

	await assertUnknown(home.path, epicId.replace("adaa-de38", "ADAA-DE38"));
});

test("edge: refuses a missing and a second argument", async () => {
	await using home = await createStore();

	readRefusal(await runAtHome(home.path, ["--json", "project", "get"]), {
		code: "error.cli.argument.missing",
		detail: { argument: "project" },
		status: 2,
	});
	const second = ["--json", "project", "get", "skeleton", "word"];
	readRefusal(await runAtHome(home.path, second), {
		code: "error.cli.argument.unexpected",
		detail: { argument: "word" },
		status: 2,
	});
});

test("edge: refuses an argument that is no id and no name", async () => {
	await using home = await createStore();

	for (const project of [
		"",
		"project_nope",
		"project_01a2a0a9-8db5-4000-8000-000000000001",
		`task_${epicId.slice("project_".length)}`,
		"acme/api",
		"../x",
		"Skeleton",
		"a--b",
	]) {
		readRefusal(await showProject(home.path, project), {
			code: "error.cli.argument.invalid",
			detail: { argument: "project" },
			status: 2,
		});
	}
});

test("edge: refuses a store that is a file", async () => {
	await using home = await createInstance();
	const path = `${home.path}/store`;
	await writeText(path, "");
	const store = pathToFileURL(path).href;
	await writeConfig(locateConfig(home.path), { version: 1, store });
	const refusal = {
		code: "error.store.connection.failed",
		detail: { store },
		status: 1,
	};

	for (const project of [epicId, "skeleton"]) {
		readRefusal(await showProject(home.path, project), refusal);
	}
	const listed = await showProjectList(home.path);
	assert.equal(listed.status, 1, listed.stderr);
	readRefusal(listed, refusal);
});
