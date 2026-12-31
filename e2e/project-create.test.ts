import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { test } from "node:test";
import { runAtHome } from "./support/home.ts";
import {
	createProject,
	listProject,
	locateProject,
	projectText,
	readProjectRecord,
	readProjectState,
	writeProjectFile,
} from "./support/project.ts";
import { createInstance } from "./support/remote.ts";

const uuidStart = "project_".length;

const create = (home: string, text: string) => {
	const result = createProject(home, writeProjectFile(home, text));
	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stderr, "");
	return JSON.parse(result.stdout);
};

const writeBodyText = (objective: string, keyResult: string) =>
	`---\nversion: 1\nname: api\n---\n# Title\n## Objective\n${objective}\n## Key Results\n${keyResult}`;

test("stores the two files of a project as stopped and prints it", () => {
	using home = createInstance();
	const before = Date.now();
	const file = writeProjectFile(home.path, projectText);

	const result = createProject(home.path, file);

	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stderr, "");
	const [id = "", ...otherList] = listProject(home.path);
	assert.deepEqual(otherList, []);
	assert.ok(id.startsWith("project_"), id);
	assert.equal(id.slice(uuidStart).length, 36);
	assert.equal(id.charAt(uuidStart + 14), "7");
	assert.deepEqual(readdirSync(locateProject(home.path, id)).sort(), [
		"record.md",
		"state.json",
	]);
	const state = JSON.parse(readProjectState(home.path, id));
	assert.ok(state.updated_at >= before && state.updated_at <= Date.now());
	assert.equal(
		readProjectState(home.path, id),
		`{
  "status": "stopped",
  "bindings": {
    "repository": [],
    "llm": []
  },
  "updated_at": ${state.updated_at}
}
`,
	);
	assert.equal(
		readProjectRecord(home.path, id),
		projectText.replace("version: 1\n", `version: 1\nid: ${id}\n`),
	);
	const printed = {
		version: 1,
		id,
		name: "account-recovery",
		title: "Account recovery",
		objective: "A user can recover an account without contacting support.",
		key_results: [
			"90% of password resets finish without a support ticket.",
			"A reset takes less than 2 minutes, from the request to the new password.",
		],
		state,
		tasks: [],
	};
	assert.equal(result.stdout, `${JSON.stringify(printed)}\n`);
});

test("edge: keeps a heading in a code fence and a heading of level 3 as text", () => {
	using home = createInstance();
	const objective = [
		"### Scope",
		"",
		"```markdown",
		"# Not a title",
		"## Key Results",
		"- not a result",
		"```",
		"",
		"    indented",
	].join("\n");

	const project = create(
		home.path,
		writeBodyText(`\n\n${objective}\n\n\n`, "\n*  first  \n\n* second\n\n"),
	);

	assert.equal(project.objective, objective);
	assert.deepEqual(project.key_results, ["first", "second"]);
	const record = readProjectRecord(home.path, project.id);
	assert.ok(
		record.endsWith(
			`# Title\n\n## Objective\n\n${objective}\n\n## Key Results\n\n- first\n- second\n`,
		),
		record,
	);
});

test("edge: keeps every line of an Objective with references and quotes", () => {
	using home = createInstance();
	const objective = [
		"    code first",
		"",
		"> - quoted",
		"> more",
		"lazy",
		"",
		"[a]: https://example.com/one",
		"[a]: https://example.com/two",
	].join("\n");

	const project = create(
		home.path,
		writeBodyText(objective, "1. first\n2. second"),
	);

	assert.equal(project.objective, objective);
	assert.deepEqual(project.key_results, ["first", "second"]);
});

test("edge: stores a name that YAML reads as another type in quotes", () => {
	using home = createInstance();

	for (const name of ["2026", "true", "null"]) {
		const project = create(
			home.path,
			projectText.replace("name: account-recovery", `name: "${name}"`),
		);

		assert.equal(project.name, name);
		const record = readProjectRecord(home.path, project.id);
		assert.ok(record.includes(`\nname: "${name}"\n`), record);
	}
});

test("edge: prints text for a person without --json", () => {
	using home = createInstance();
	writeProjectFile(home.path, projectText);

	const result = runAtHome(home.path, ["project", "create", "project.md"]);

	assert.equal(result.status, 0, result.stderr);
	assert.ok(result.stdout.includes("account-recovery"), result.stdout);
});
