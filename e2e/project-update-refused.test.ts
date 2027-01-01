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

const createStored = async () => {
	const home = await createInstance();
	const file = await writeProjectFile(home.path, projectText);
	const result = await createProject(home.path, file);
	assert.equal(result.status, 0, result.stderr);
	const id: string = JSON.parse(result.stdout).id;
	return Object.assign(home, { id });
};

const retitle: [string, string] = [
	"# Account recovery",
	"# Account recovery by mail",
];

const assertKept = async (
	{ path, id }: Stored,
	{ argumentList, refused }: Attempt,
) => {
	const before = await readProjectRecord(path, id);
	assertRefused(await runProjectUpdate(path, argumentList), refused);
	assert.equal(await readProjectRecord(path, id), before);
};

test("refuses another name, a wrong file, an unknown project and a locked record", async () => {
	await using home = await createStored();
	const renamed = await writeChangedProject(home.path, [
		"name: account-recovery",
		"name: billing",
	]);
	await assertKept(home, {
		argumentList: [projectName, renamed],
		refused: {
			code: "error.project.field.immutable",
			detail: { file: renamed, property: "name" },
		},
	});
	const wrong = await writeChangedProject(home.path, [
		"## Key Results",
		"## Notes\n\n## Key Results",
	]);
	await assertKept(home, {
		argumentList: [projectName, wrong],
		refused: {
			code: "error.project.record.invalid",
			detail: { file: wrong, property: "objective" },
		},
	});
	const file = await writeChangedProject(home.path, retitle);
	await assertKept(home, {
		argumentList: ["billing", file],
		refused: {
			code: "error.store.project.unknown",
			detail: { project: "billing" },
		},
	});
	const record = join(locateProject(home.path, home.id), "record.md");
	await writeText(`${record}.lock`, "other");
	await assertKept(home, {
		argumentList: [projectName, file],
		refused: {
			code: "error.store.project.locked",
			detail: { file: record },
		},
	});
});

test("edge: refuses a file that does not exist", async () => {
	await using home = await createStored();
	const file = join(home.path, "missing.md");
	const before = await readProjectRecord(home.path, home.id);

	const result = await runProjectUpdate(home.path, [home.id, "missing.md"]);

	assertRefused(result, {
		code: "error.project.record.unreadable",
		detail: { file },
	});
	assert.equal(await readProjectRecord(home.path, home.id), before);
});
