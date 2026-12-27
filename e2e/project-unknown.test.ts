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

const createStore = () => {
	const home = createInstance();
	writeStoredProject(home.path, epicId, {
		record: epicRecord,
		state: epicState,
	});
	return home;
};

const assertUnknown = (home: string, project: string) => {
	readRefusal(showProject(home, project), {
		code: unknown,
		detail: { project },
		status: 1,
	});
};

test("refuses an id and a name without a project", () => {
	using home = createStore();

	assertUnknown(home.path, absentId);
	assertUnknown(home.path, "account-recovery");
});

test("edge: does not know a project in an empty store", () => {
	using home = createInstance();

	assertUnknown(home.path, absentId);
	assertUnknown(home.path, "2026");
});

test("edge: does not know an id in another case", () => {
	using home = createStore();

	assertUnknown(home.path, epicId.replace("adaa-de38", "ADAA-DE38"));
});

test("edge: refuses a missing and a second argument", () => {
	using home = createStore();

	readRefusal(runAtHome(home.path, ["--json", "project", "get"]), {
		code: "error.cli.argument.missing",
		detail: { argument: "project" },
		status: 2,
	});
	const second = ["--json", "project", "get", "skeleton", "word"];
	readRefusal(runAtHome(home.path, second), {
		code: "error.cli.argument.unexpected",
		detail: { argument: "word" },
		status: 2,
	});
});

test("edge: refuses an argument that is no id and no name", () => {
	using home = createStore();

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
		readRefusal(showProject(home.path, project), {
			code: "error.cli.argument.invalid",
			detail: { argument: "project" },
			status: 2,
		});
	}
});

test("edge: refuses a store that is a file", () => {
	using home = createInstance();
	const path = `${home.path}/store`;
	writeText(path, "");
	const store = pathToFileURL(path).href;
	writeConfig(locateConfig(home.path), { version: 1, store });
	const refusal = {
		code: "error.store.connection.failed",
		detail: { store },
		status: 1,
	};

	for (const project of [epicId, "skeleton"]) {
		readRefusal(showProject(home.path, project), refusal);
	}
	const listed = showProjectList(home.path);
	assert.equal(listed.status, 1, listed.stderr);
	readRefusal(listed, refusal);
});
