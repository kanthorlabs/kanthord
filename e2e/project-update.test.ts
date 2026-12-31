import assert from "node:assert/strict";
import { test } from "node:test";
import { projectName } from "./support/bind.ts";
import { runAtHome } from "./support/home.ts";
import {
	projectText,
	readProjectRecord,
	readProjectState,
	writeProjectFile,
} from "./support/project.ts";
import { createFirst, mustChangeProject } from "./support/project-change.ts";
import { showProject } from "./support/project-store.ts";
import {
	mustUpdateProject,
	writeChangedProject,
} from "./support/project-update.ts";
import { createTaskHome } from "./support/task.ts";

const changedText = `---
version: 1
name: account-recovery
---

# Account recovery by mail

## Objective

A user can recover an account with a link in a mail.

### Scope

Only the password.

## Key Results

- 95% of password resets finish without a support ticket.
- A reset takes less than 1 minute.
- A link works once.
`;

const renderStored = (text: string, id: string) =>
	text.replace("version: 1\n", `version: 1\nid: ${id}\n`);

test("replaces the record of a stopped and of a started project", () => {
	using home = createTaskHome();
	createFirst(home.path, "reset-table");
	const state = readProjectState(home.path, home.id);
	const file = writeProjectFile(home.path, changedText);

	const updated = mustUpdateProject(home.path, [projectName, file]);

	assert.equal(
		readProjectRecord(home.path, home.id),
		renderStored(changedText, home.id),
	);
	assert.equal(readProjectState(home.path, home.id), state);
	assert.equal(updated, showProject(home.path, home.id).stdout);
	const project = JSON.parse(updated);
	assert.equal(project.id, home.id);
	assert.equal(project.name, projectName);
	assert.equal(project.title, "Account recovery by mail");
	assert.equal(
		project.objective,
		"A user can recover an account with a link in a mail.\n\n### Scope\n\nOnly the password.",
	);
	assert.deepEqual(project.key_results, [
		"95% of password resets finish without a support ticket.",
		"A reset takes less than 1 minute.",
		"A link works once.",
	]);
	assert.deepEqual(project.state, JSON.parse(state));
	assert.equal(project.tasks.length, 1);

	mustChangeProject(home.path, "start");
	const startedState = readProjectState(home.path, home.id);
	const restored = writeProjectFile(home.path, projectText);

	const again = JSON.parse(mustUpdateProject(home.path, [home.id, restored]));

	assert.equal(
		readProjectRecord(home.path, home.id),
		renderStored(projectText, home.id),
	);
	assert.equal(readProjectState(home.path, home.id), startedState);
	assert.equal(again.title, "Account recovery");
	assert.equal(again.state.status, "started");
	assert.deepEqual(
		again.tasks.map(({ name, status }: Record<string, string>) => [
			name,
			status,
		]),
		[["reset-table", "available"]],
	);
});

test("edge: prints text for a person without --json", () => {
	using home = createTaskHome();
	const file = writeChangedProject(home.path, [
		"# Account recovery",
		"# Account recovery by mail",
	]);

	const result = runAtHome(home.path, ["project", "update", home.id, file]);

	assert.equal(result.status, 0, result.stderr);
	assert.ok(result.stdout.includes("Account recovery by mail"), result.stdout);
});
