import assert from "node:assert/strict";
import { test } from "node:test";
import {
	createBindable,
	mustBind,
	projectName,
	readBoundState,
} from "./support/bind.ts";
import { runAtHome } from "./support/home.ts";
import { showProject } from "./support/project-store.ts";

const sol = [projectName, "llm", "sol"];

const readList = (state: string) => JSON.parse(state).bindings.llm;

test("binds a model, prints and shows the project, and replaces the model", async () => {
	await using home = await createBindable();
	const before = Date.now();
	const argumentList = ["--json", "project", "bind", ...sol];

	const result = await runAtHome(home.path, [
		...argumentList,
		"scripted/happy-path:high",
	]);

	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stderr, "");
	const state = JSON.parse(await readBoundState(home));
	assert.ok(state.updated_at >= before && state.updated_at <= Date.now());
	const expected = {
		status: "stopped",
		bindings: {
			repository: [],
			llm: [{ name: "sol", model: "scripted/happy-path:high" }],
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
	assert.equal(shown.stdout, result.stdout, shown.stderr);

	const project = await mustBind(home.path, [
		...sol,
		"scripted/happy-path:low",
	]);

	const replaced = [{ name: "sol", model: "scripted/happy-path:low" }];
	assert.deepEqual(readList(await readBoundState(home)), replaced);
	assert.deepEqual(project.state, JSON.parse(await readBoundState(home)));
});

test("edge: adds a new binding at the end and keeps the place of the others", async () => {
	await using home = await createBindable();
	await mustBind(home.path, [
		projectName,
		"repository",
		"sol",
		"local/api",
		"--ref-base=main",
	]);
	const repositoryList = JSON.parse(await readBoundState(home)).bindings
		.repository;
	await mustBind(home.path, [...sol, "scripted/happy-path:off"]);
	await mustBind(home.path, [
		home.id,
		"llm",
		"luna",
		"scripted/happy-path:max",
	]);

	await mustBind(home.path, [...sol, "scripted/happy-path:xhigh"]);

	const { bindings } = JSON.parse(await readBoundState(home));
	assert.deepEqual(bindings.llm, [
		{ name: "sol", model: "scripted/happy-path:xhigh" },
		{ name: "luna", model: "scripted/happy-path:max" },
	]);
	assert.deepEqual(bindings.repository, repositoryList);
});

test("edge: prints text without --json", async () => {
	await using home = await createBindable();

	const result = await runAtHome(home.path, [
		"project",
		"bind",
		...sol,
		"scripted/happy-path:minimal",
	]);

	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stderr, "");
	assert.ok(result.stdout.includes(projectName), result.stdout);
});
