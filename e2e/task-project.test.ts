import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { projectName } from "./support/bind.ts";
import { runAtHome, writeText } from "./support/home.ts";
import { locateProject } from "./support/project.ts";
import {
	createTask,
	createTaskHome,
	listTask,
	taskText,
	writeTaskFile,
} from "./support/task.ts";

type Refused = {
	code: string;
	detail: Record<string, string>;
	status: number;
};

const run = (home: string, argumentList: string[]) =>
	runAtHome(home, ["--json", "task", "create", ...argumentList]);

const assertRefused = (
	result: Awaited<ReturnType<typeof run>>,
	{ code, detail, status }: Refused,
) => {
	const context = `${result.stderr}${result.stdout}`;
	assert.equal(result.status, status, context);
	assert.equal(result.stdout, "", context);
	const failure = JSON.parse(result.stderr);
	assert.equal(failure.code, code, context);
	assert.deepEqual(failure.detail, detail, context);
};

const missing = {
	code: "error.cli.option.missing",
	detail: { option: "--project" },
	status: 2,
};

test("refuses task create without --project before it reads the config", async () => {
	await using home = await createTaskHome();
	const file = await writeTaskFile(home.path, taskText);

	assertRefused(await run(home.path, [file]), missing);
	assertRefused(await run(home.path, [file, "--config", "none.json"]), missing);
	assert.deepEqual(await listTask(home.path, home.id), []);
});

test("edge: names every other error of the command line first", async () => {
	await using home = await createTaskHome();

	assertRefused(await run(home.path, ["a.md", "file://b.md"]), {
		code: "error.cli.argument.invalid",
		detail: { argument: "file" },
		status: 2,
	});
	assertRefused(await run(home.path, []), {
		code: "error.cli.argument.missing",
		detail: { argument: "file" },
		status: 2,
	});
	assertRefused(await run(home.path, ["a.md", "--project", "A_b"]), {
		code: "error.cli.option.invalid",
		detail: { option: "--project" },
		status: 2,
	});
});

test("edge: refuses a project that does not exist or is broken", async () => {
	await using home = await createTaskHome();
	const file = await writeTaskFile(home.path, taskText);
	const unknownId = "project_01a2a0a9-8db5-7000-8000-000000000001";

	for (const project of ["other", unknownId]) {
		assertRefused(await run(home.path, [file, "--project", project]), {
			code: "error.store.project.unknown",
			detail: { project },
			status: 1,
		});
	}
	const state = join(locateProject(home.path, home.id), "state.json");
	await writeText(state, "junk");
	assertRefused(await run(home.path, [file, "--project", home.id]), {
		code: "error.project.record.unreadable",
		detail: { file: state },
		status: 1,
	});
	assert.deepEqual(await listTask(home.path, home.id), []);
});

test("edge: refuses a binding that the project does not have", async () => {
	await using home = await createTaskHome();

	for (const { from, to, kind, binding } of [
		{ from: "name: api", to: "name: web", kind: "repository", binding: "web" },
		{ from: "name: luna", to: "name: sol", kind: "llm", binding: "sol" },
		{ from: "name: luna", to: "name: api", kind: "llm", binding: "api" },
	]) {
		const file = await writeTaskFile(home.path, taskText.replace(from, to));

		const result = await createTask(home.path, file);

		assertRefused(result, {
			code: "error.task.binding.unknown",
			detail: { file, kind, binding },
			status: 1,
		});
	}
	assert.deepEqual(await listTask(home.path, home.id), []);
});

test("edge: takes the id of the project for --project", async () => {
	await using home = await createTaskHome();
	const file = await writeTaskFile(home.path, taskText);

	const result = await run(home.path, [file, "--project", home.id]);

	assert.equal(result.status, 0, result.stderr);
	assert.equal(JSON.parse(result.stdout).project_id, home.id);
	assert.notEqual(home.id, projectName);
});
