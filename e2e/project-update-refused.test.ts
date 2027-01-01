import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { projectName } from "./support/bind.ts";
import { writeText } from "./support/home.ts";
import {
	assertRefused,
	createProject,
	locateProject,
	projectText,
	readProjectRecord,
	writeProjectFile,
} from "./support/project.ts";
import {
	runProjectUpdate,
	writeChangedProject,
} from "./support/project-update.ts";
import { createInstance } from "./support/remote.ts";

type Stored = { path: string; id: string };

type Attempt = {
	argumentList: string[];
	refused: Parameters<typeof assertRefused>[1];
};

const createStored = () => {
	const home = createInstance();
	const file = writeProjectFile(home.path, projectText);
	const result = createProject(home.path, file);
	assert.equal(result.status, 0, result.stderr);
	const id: string = JSON.parse(result.stdout).id;
	return Object.assign(home, { id });
};

const retitle: [string, string] = [
	"# Account recovery",
	"# Account recovery by mail",
];

const assertKept = (
	{ path, id }: Stored,
	{ argumentList, refused }: Attempt,
) => {
	const before = readProjectRecord(path, id);
	assertRefused(runProjectUpdate(path, argumentList), refused);
	assert.equal(readProjectRecord(path, id), before);
};

test("refuses another name, a wrong file, an unknown project and a locked record", () => {
	using home = createStored();
	const renamed = writeChangedProject(home.path, [
		"name: account-recovery",
		"name: billing",
	]);
	assertKept(home, {
		argumentList: [projectName, renamed],
		refused: {
			code: "error.project.field.immutable",
			detail: { file: renamed, property: "name" },
		},
	});
	const wrong = writeChangedProject(home.path, [
		"## Key Results",
		"## Notes\n\n## Key Results",
	]);
	assertKept(home, {
		argumentList: [projectName, wrong],
		refused: {
			code: "error.project.record.invalid",
			detail: { file: wrong, property: "objective" },
		},
	});
	const file = writeChangedProject(home.path, retitle);
	assertKept(home, {
		argumentList: ["billing", file],
		refused: {
			code: "error.store.project.unknown",
			detail: { project: "billing" },
		},
	});
	const record = join(locateProject(home.path, home.id), "record.md");
	writeText(`${record}.lock`, "other");
	assertKept(home, {
		argumentList: [projectName, file],
		refused: {
			code: "error.store.project.locked",
			detail: { file: record },
		},
	});
});

test("edge: refuses a file that does not exist", () => {
	using home = createStored();
	const file = join(home.path, "missing.md");
	const before = readProjectRecord(home.path, home.id);

	const result = runProjectUpdate(home.path, [home.id, "missing.md"]);

	assertRefused(result, {
		code: "error.project.record.unreadable",
		detail: { file },
	});
	assert.equal(readProjectRecord(home.path, home.id), before);
});
