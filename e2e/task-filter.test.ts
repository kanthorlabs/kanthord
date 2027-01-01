import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { projectName } from "./support/bind.ts";
import { readLineList, runAtHome, writeText } from "./support/home.ts";
import { locateProject } from "./support/project.ts";
import { readRefusal } from "./support/remote.ts";
import {
	changeFile,
	createSecondProject,
	createTaskHome,
	locateTask,
	mustCreateTask,
	mustRunTask,
	runTask,
	secondProjectName,
	taskText,
	writeTaskFile,
} from "./support/task.ts";

type Refused = {
	argumentList: string[];
	code: string;
	detail: Record<string, string>;
	status: number;
};

const unknownId = "project_01a2a0a9-8db5-7000-8000-000000000001";

const list = (home: string, optionList: string[]) =>
	mustRunTask(home, ["list", ...optionList]);

const createTwo = async () => {
	const home = await createTaskHome();
	const billing = await createSecondProject(home.path);
	const reset = await mustCreateTask(home.path, {
		name: "reset-table",
		project: projectName,
	});
	const invoice = await mustCreateTask(home.path, {
		name: "invoice",
		project: secondProjectName,
	});
	return Object.assign(home, { billing, reset, invoice });
};

test("keeps the tasks of one project and of one status", async () => {
	await using home = await createTwo();
	const { billing, reset, invoice } = home;

	const byName = await list(home.path, ["--project", projectName]);
	const byId = await list(home.path, ["--project", home.id]);
	const otherByName = await list(home.path, ["--project", secondProjectName]);
	const otherById = await list(home.path, ["--project", billing]);
	const pending = await list(home.path, ["--status", "pending"]);
	const paused = await list(home.path, ["--status", "paused"]);
	const both = await list(home.path, [
		"--project",
		billing,
		"--status",
		"pending",
	]);

	assert.equal(byName, reset.line);
	assert.equal(byId, reset.line);
	assert.equal(otherByName, invoice.line);
	assert.equal(otherById, invoice.line);
	assert.equal(pending, `${reset.line}${invoice.line}`);
	assert.equal(paused, "");
	assert.equal(both, invoice.line);
});

test("edge: keeps the tasks that have the status now", async () => {
	await using home = await createTwo();
	const file = join(locateTask(home, home.reset.id), "state.json");
	await changeFile(file, { from: '"pending"', to: '"paused"' });

	const paused = await mustRunTask(home.path, ["list", "--status", "paused"]);
	const pending = await mustRunTask(home.path, ["list", "--status", "pending"]);

	assert.deepEqual(
		readLineList(paused).map(({ id }) => id),
		[home.reset.id],
	);
	assert.equal(pending, home.invoice.line);
});

test("edge: refuses a wrong option of each command", async () => {
	await using home = await createTaskHome();
	const file = await writeTaskFile(home.path, taskText);
	const invalid = "error.cli.option.invalid";
	const unknown = "error.cli.option.unknown";
	const missing = "error.store.project.unknown";
	const caseList: Refused[] = [
		{
			argumentList: ["list", "--status", "done"],
			code: invalid,
			detail: { option: "--status" },
			status: 2,
		},
		{
			argumentList: ["list", "--project", "A_b"],
			code: invalid,
			detail: { option: "--project" },
			status: 2,
		},
		{
			argumentList: ["list", "--project", "other"],
			code: missing,
			detail: { project: "other" },
			status: 1,
		},
		{
			argumentList: ["list", "--project", unknownId],
			code: missing,
			detail: { project: unknownId },
			status: 1,
		},
		{
			argumentList: [
				"create",
				file,
				"--project",
				projectName,
				"--status",
				"pending",
			],
			code: unknown,
			detail: { option: "--status" },
			status: 2,
		},
		{
			argumentList: ["get", "a/b", "--project", projectName],
			code: unknown,
			detail: { option: "--project" },
			status: 2,
		},
	];

	for (const { argumentList, code, detail, status } of caseList) {
		const result = await runTask(home.path, argumentList);

		readRefusal(result, { code, detail, status });
	}
	const listed = await runAtHome(home.path, [
		"--json",
		"project",
		"list",
		"--project",
		projectName,
	]);
	readRefusal(listed, {
		code: unknown,
		detail: { option: "--project" },
		status: 2,
	});
	assert.equal(await mustRunTask(home.path, ["list"]), "");
});

test("edge: names the error of a project that cannot be read", async () => {
	await using home = await createTwo();
	const file = join(locateProject(home.path, home.id), "state.json");
	await writeText(file, "junk");
	const code = "error.project.record.unreadable";
	const detail = { file };

	const one = await runTask(home.path, ["list", "--project", home.id]);
	const byName = await runTask(home.path, ["list", "--project", projectName]);
	const all = await mustRunTask(home.path, ["list"]);
	const filtered = await mustRunTask(home.path, ["list", "--status", "paused"]);

	readRefusal(one, { code, detail, status: 1 });
	readRefusal(byName, {
		code: "error.store.project.unknown",
		detail: { project: projectName },
		status: 1,
	});
	const [broken, valid, ...restList] = readLineList(all);
	assert.deepEqual(restList, []);
	assert.equal(broken.error.code, code, all);
	assert.deepEqual(broken.error.detail, detail, all);
	assert.equal(valid.id, home.invoice.id);
	assert.deepEqual(readLineList(filtered), [broken]);
});
