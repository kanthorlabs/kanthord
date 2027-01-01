import assert from "node:assert/strict";
import { test } from "node:test";
import {
	bind,
	bindApi,
	createBindable,
	mustBind,
	projectName,
	readBoundState,
} from "./support/bind.ts";
import { runAtHome } from "./support/home.ts";
import { showProject } from "./support/project-store.ts";

test("binds a repository, stores the binding, prints and shows the project", async () => {
	await using home = await createBindable();
	const created = JSON.parse(await readBoundState(home));
	const before = Date.now();

	const result = await bindApi(home.path, [
		"--ref-base",
		"main",
		"--setup",
		"pnpm install --frozen-lockfile",
		"--setup=node --run build",
		"--regression",
		"check=node --run check",
		"--regression=unit=env MODE=unit node --test",
	]);

	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stderr, "");
	const state = JSON.parse(await readBoundState(home));
	assert.ok(state.updated_at >= before && state.updated_at <= Date.now());
	assert.ok(state.updated_at >= created.updated_at);
	const expected = {
		status: "stopped",
		bindings: {
			repository: [
				{
					name: "api",
					repository: "local/api",
					ref_base: "main",
					setup: ["pnpm install --frozen-lockfile", "node --run build"],
					regression: {
						check: "node --run check",
						unit: "env MODE=unit node --test",
					},
				},
			],
			llm: [],
		},
		updated_at: state.updated_at,
	};
	assert.equal(
		await readBoundState(home),
		`${JSON.stringify(expected, null, 2)}\n`,
	);
	const printed = JSON.parse(result.stdout);
	assert.deepEqual(printed.state, expected);
	assert.equal(result.stdout, `${JSON.stringify(printed)}\n`);
	const shown = await showProject(home.path, projectName);
	assert.equal(shown.status, 0, shown.stderr);
	assert.equal(shown.stdout, result.stdout);
});

test("edge: takes the id of a project and gives no setup and no regression", async () => {
	await using home = await createBindable();

	const project = await mustBind(home.path, [
		home.id,
		"repository",
		"api",
		"local/api",
		"--ref-base=main",
	]);

	assert.deepEqual(project.state.bindings.repository, [
		{
			name: "api",
			repository: "local/api",
			ref_base: "main",
			setup: [],
			regression: {},
		},
	]);
});

test("edge: takes an option before the command and prints text without --json", async () => {
	await using home = await createBindable();

	const result = await runAtHome(home.path, [
		"--setup",
		"-first",
		"project",
		"bind",
		projectName,
		"repository",
		"api",
		"local/api",
		"--ref-base",
		"main",
		"--setup",
		"second",
	]);

	assert.equal(result.status, 0, result.stderr);
	assert.ok(result.stdout.includes(projectName), result.stdout);
	const [binding] = JSON.parse(await readBoundState(home)).bindings.repository;
	assert.deepEqual(binding.setup, ["-first", "second"]);
	const unchanged = await bind(home.path, [
		projectName,
		"repository",
		"api",
		"local/api",
	]);
	assert.equal(unchanged.status, 0, unchanged.stderr);
});
