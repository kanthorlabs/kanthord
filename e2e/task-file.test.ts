import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { makeFolder, setMode } from "./support/file.ts";
import { readLineList } from "./support/home.ts";
import { assertRefused } from "./support/project.ts";
import {
	createTask,
	createTaskHome,
	listTask,
	taskText,
	writeTaskFile,
} from "./support/task.ts";

type Change = { from: string; to: string; property: string };

type Case = [from: string, to: string, property: string];

const unreadable = "error.task.record.unreadable";

const lastItem = "- **used-link**: A used link is refused with 410.\n";

const firstItem = "- **fresh-link**: A fresh link changes the password.";

const title = "# Add the password reset endpoint";

const requirementText =
	"What exists now, what to build, and what must not change.";

const name = "name: password-reset-endpoint";

const time = "limits_time: 60m";

const retry = "limits_retry: 3";

const criterionSection = `## Criterion\n\n${firstItem}\n${lastItem}`;

const freshCommand = "fresh-link: node --test e2e/reset-fresh.test.ts";

const verification = `verification:\n  ${freshCommand}\n  used-link: node --test e2e/reset-used.test.ts\n`;

const assertInvalid = async (changeList: Change[]) => {
	await using home = await createTaskHome();
	for (const { from, to, property } of changeList) {
		assert.ok(taskText.includes(from), from);
		const text = taskText.replace(from, () => to);
		const file = await writeTaskFile(home.path, text);

		const result = await createTask(home.path, file);

		assert.equal(result.status, 1, `${text}${result.stdout}`);
		assertRefused(result, {
			code: "error.task.record.invalid",
			detail: { file, property },
		});
	}
	assert.deepEqual(await listTask(home.path, home.id), []);
};

const addLine = (line: string, property: string) => ({
	from: name,
	to: `${name}\n${line}`,
	property,
});

const replaceItem = (to: string) => ({
	from: firstItem,
	to,
	property: "criterion",
});

test("refuses a file that does not exist and stores nothing", async () => {
	await using home = await createTaskHome();
	const file = join(home.path, "missing.md");

	const result = await createTask(home.path, "missing.md");

	assertRefused(result, { code: unreadable, detail: { file } });
	assert.deepEqual(await listTask(home.path, home.id), []);
});

test("edge: refuses a file without frontmatter or with YAML that cannot be read", async () => {
	await using home = await createTaskHome();

	for (const text of [
		"",
		`${title}\n`,
		taskText.replace("version: 1", 'version: "1'),
		taskText.replace("version: 1", "version: 1\nversion: 1"),
		taskText.replace("  llm:", "  llm:\n    name: luna\n  llm:"),
	]) {
		const file = await writeTaskFile(home.path, text);

		const result = await createTask(home.path, file);

		assertRefused(result, { code: unreadable, detail: { file } });
	}
	assert.deepEqual(await listTask(home.path, home.id), []);
});

test("edge: refuses a frontmatter with the key __proto__ at any depth", async () => {
	await using home = await createTaskHome();

	for (const [from, to] of [
		["labels: {}", "labels: { __proto__: x }"],
		["labels: {}", 'labels: { "__proto__": x }'],
		["labels: {}", "labels: { os: &key __proto__, *key : x }"],
		["labels: {}", "labels: {}\n__proto__: x"],
		["    name: luna", "    name: luna\n    __proto__: x"],
		["verification:\n", "verification:\n  __proto__: node x\n"],
	] as const) {
		assert.ok(taskText.includes(from), from);
		const file = await writeTaskFile(
			home.path,
			taskText.replace(from, () => to),
		);

		const result = await createTask(home.path, file);

		assertRefused(result, { code: unreadable, detail: { file } });
	}
	assert.deepEqual(await listTask(home.path, home.id), []);
});

test("edge: refuses a folder and a file without permission", async () => {
	await using home = await createTaskHome();
	const folder = join(home.path, "folder.md");
	await makeFolder(folder);
	const file = await writeTaskFile(home.path, taskText);
	await setMode(file, 0);

	for (const path of [folder, file]) {
		const result = await createTask(home.path, path);

		assertRefused(result, { code: unreadable, detail: { file: path } });
	}
	assert.deepEqual(await listTask(home.path, home.id), []);
});

test("edge: names the property of the frontmatter that is wrong", async () => {
	const caseList: Case[] = [
		["version: 1", "version: 2", "version"],
		[name, "name: a--b", "name"],
		[name, "name: 2026", "name"],
		["kind: coding", "kind: writing", "kind"],
		["labels: {}", "labels: null", "labels"],
		["labels: {}", "labels: []", "labels"],
		["labels: {}", "labels: { os: 1 }", "labels.os"],
		["dependencies: []", "dependencies: null", "dependencies"],
		["dependencies: []", "dependencies: [a, a]", "dependencies"],
		["dependencies: []", "dependencies: [a--b]", "dependencies.0"],
		["    name: api", "    name: a_b", "bindings.repository.name"],
		["\n    ref_target: null", "", "bindings.repository.ref_target"],
		["ref_target: null", "ref_target: a..b", "bindings.repository.ref_target"],
		["name: luna", "name: null", "bindings.llm.name"],
		["name: luna", "name: luna\n    model: a", "bindings.llm.model"],
		[time, "limits_time: 1.5h", "limits_time"],
		[time, "limits_time: 0m", "limits_time"],
		[time, "limits_time: 05m", "limits_time"],
		[time, "limits_time: 60s", "limits_time"],
		[time, "limits_time: 60", "limits_time"],
		[`${retry}\n`, "", "limits_retry"],
		[retry, "limits_retry: -1", "limits_retry"],
		[retry, "limits_retry: 1.5", "limits_retry"],
		[retry, 'limits_retry: "3"', "limits_retry"],
		["type: feat", "type: feature", "coding.type"],
		[verification, "verification: {}\n", "verification"],
		[freshCommand, 'fresh-link: ""', "verification.fresh-link"],
		[freshCommand, 'fresh-link: "a\\nb"', "verification.fresh-link"],
		[freshCommand, "a--b: node x", "verification.a--b"],
	];

	await assertInvalid([
		addLine("colour: red", "colour"),
		addLine("id: task_01a2a0a9-8db5-7000-8000-000000000002", "id"),
		addLine(
			"project_id: project_01a2a0a9-8db5-7000-8000-000000000001",
			"project_id",
		),
		...caseList.map(([from, to, property]) => ({ from, to, property })),
	]);
});

test("edge: refuses a body with a wrong title", async () => {
	const property = "title";

	await assertInvalid([
		{ from: `${title}\n`, to: "", property },
		{ from: title, to: "#", property },
		{ from: title, to: `${title}\n\nText`, property },
		{ from: title, to: `${title}\n\n## Notes`, property },
		{ from: title, to: "Add the endpoint #\n===", property },
		{ from: lastItem, to: `${lastItem}\n# Another\n`, property },
	]);
});

test("edge: refuses a body with a wrong Requirement", async () => {
	const property = "requirement";

	await assertInvalid([
		{ from: `## Requirement\n\n${requirementText}\n\n`, to: "", property },
		{ from: `${requirementText}\n\n`, to: "", property },
		{ from: "## Requirement", to: "## Objective", property },
		{ from: "## Criterion", to: "## Notes\n\n## Criterion", property },
	]);
});

test("edge: names the Requirement and the Criterion for another section in the place of the list", async () => {
	await using home = await createTaskHome();
	const file = await writeTaskFile(
		home.path,
		taskText.replace(criterionSection, "## Notes\n\nText\n"),
	);

	const result = await createTask(home.path, file);

	assert.equal(result.status, 1, result.stdout);
	assert.deepEqual(
		readLineList(result.stderr).map(({ detail }) => detail),
		[
			{ file, property: "requirement" },
			{ file, property: "criterion" },
		],
	);
});

test("edge: refuses a body with a wrong Criterion list", async () => {
	const property = "criterion";

	await assertInvalid([
		{ from: criterionSection, to: "", property },
		{ from: criterionSection, to: "## Criterion\n", property },
		{ from: lastItem, to: `${lastItem}\nText\n`, property },
		{ from: lastItem, to: `${lastItem}\n## Notes\n`, property },
		replaceItem("- **fresh-link**: A fresh link\n  changes the password."),
		replaceItem("- **used-link**: A fresh link changes the password."),
		replaceItem("- A fresh link changes the password."),
		replaceItem("- **fresh-link** A fresh link changes the password."),
		replaceItem("- fresh-link: A fresh link changes the password."),
		replaceItem("- **fresh-link**:A fresh link changes the password."),
		replaceItem("- **fresh-link**: "),
		replaceItem("- **Fresh**: A fresh link changes the password."),
		replaceItem("- [ ] **fresh-link**: A fresh link changes the password."),
	]);
});
