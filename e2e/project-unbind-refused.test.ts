import { join } from "node:path";
import { test } from "node:test";
import { projectName } from "./support/bind.ts";
import { writeText } from "./support/home.ts";
import { locateProject } from "./support/project.ts";
import { createTaskHome, locateTask, mustCreateTask } from "./support/task.ts";
import { assertUnbindRefused } from "./support/unbind.ts";

const api = [projectName, "repository", "api"];

test("refuses a binding that the project does not have", async () => {
	await using home = await createTaskHome();
	const caseList = [
		{ kind: "repository", binding: "web" },
		{ kind: "repository", binding: "luna" },
		{ kind: "llm", binding: "api" },
	];

	for (const { kind, binding } of caseList) {
		await assertUnbindRefused(home, [projectName, kind, binding], {
			code: "error.project.binding.unknown",
			detail: { kind, binding },
			status: 1,
		});
	}
});

test("edge: refuses another form of the command line", async () => {
	await using home = await createTaskHome();
	const caseList = [
		{ argument: "project", given: api.with(0, "a/b") },
		{ argument: "kind", given: api.with(1, "model") },
		{ argument: "binding", given: api.with(2, "a_b") },
	];

	for (const { argument, given } of caseList) {
		await assertUnbindRefused(home, given, {
			code: "error.cli.argument.invalid",
			detail: { argument },
			status: 2,
		});
	}
	await assertUnbindRefused(home, api.slice(0, 2), {
		code: "error.cli.argument.missing",
		detail: { argument: "binding" },
		status: 2,
	});
	await assertUnbindRefused(home, [...api, "extra"], {
		code: "error.cli.argument.unexpected",
		detail: { argument: "extra" },
		status: 2,
	});
});

test("edge: refuses a project that does not exist", async () => {
	await using home = await createTaskHome();

	await assertUnbindRefused(home, api.with(0, "nothing"), {
		code: "error.store.project.unknown",
		detail: { project: "nothing" },
		status: 1,
	});
});

test("edge: refuses while a task cannot be read", async () => {
	await using home = await createTaskHome();
	const { id } = await mustCreateTask(home.path, {
		name: "reset-table",
		project: projectName,
	});
	const file = join(locateTask(home, id), "state.json");
	await writeText(file, "{");

	await assertUnbindRefused(home, api, {
		code: "error.task.record.unreadable",
		detail: { file },
		status: 1,
	});
});

test("edge: refuses to write a locked state", async () => {
	await using home = await createTaskHome();
	const file = join(locateProject(home.path, home.id), "state.json");
	await writeText(`${file}.lock`, "other");

	await assertUnbindRefused(home, api, {
		code: "error.store.project.locked",
		detail: { file },
		status: 1,
	});
});
