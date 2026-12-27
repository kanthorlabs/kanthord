import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { writeText } from "./support/home.ts";
import { createProject, listProject } from "./support/project.ts";
import {
	createScriptHome,
	runCreate,
	scriptProject,
} from "./support/skill-script.ts";

const projectFile = `---
version: 1
name: report-export
---

# Report export

## Objective

A user can export a report without help.

## Key Results

- An export ends in less than 1 minute.
- Every export has the \`csv\` format.
`;

test("prints the file of the project, which project create accepts", () => {
	using home = createScriptHome();
	const before = listProject(home.path);

	const result = runCreate(home.path, ["--project"]);

	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stderr, "");
	assert.equal(result.stdout, projectFile);
	assert.deepEqual(listProject(home.path), before);
	const file = join(home.path, "report-export.md");
	writeText(file, result.stdout);
	const created = createProject(home.path, file);
	assert.equal(created.status, 0, created.stderr);
	const project = JSON.parse(created.stdout);
	assert.equal(project.name, scriptProject);
	assert.equal(project.title, "Report export");
	assert.equal(project.objective, "A user can export a report without help.");
	assert.deepEqual(project.key_results, [
		"An export ends in less than 1 minute.",
		"Every export has the `csv` format.",
	]);
});
