import assert from "node:assert/strict";
import { test } from "node:test";
import {
	addBranch,
	addRepository,
	assertBindRefused,
	bind,
	createBindable,
	locateRemote,
	mustBind,
	projectName,
	readBoundState,
} from "./support/bind.ts";
import { removePath } from "./support/file.ts";

const readList = (state: string) => JSON.parse(state).bindings.repository;

const api = [projectName, "repository", "api", "local/api"];

const web = [projectName, "repository", "web", "local/api"];

const stored = {
	name: "api",
	repository: "local/api",
	ref_base: "main",
	setup: ["first", "second"],
	regression: { check: "node --run check", unit: "node --test" },
};

const other = {
	name: "web",
	repository: "local/api",
	ref_base: "main",
	setup: [],
	regression: {},
};

const storedOption = [
	"--ref-base=main",
	"--setup=first",
	"--setup=second",
	"--regression=check=node --run check",
	"--regression=unit=node --test",
];

test("replaces each given property and keeps the others and the place", async () => {
	await using home = await createBindable();
	await addBranch(locateRemote(home.path, "api"), "release/next");
	await mustBind(home.path, [...api, ...storedOption]);
	await mustBind(home.path, [...web, "--ref-base=main"]);
	assert.deepEqual(readList(await readBoundState(home)), [stored, other]);
	const changedBranch = { ...stored, ref_base: "release/next" };
	const changedSetup = { ...changedBranch, setup: ["third"] };
	const changedMap = { ...changedSetup, regression: { lint: "biome ci" } };
	const caseList = [
		{ option: "--ref-base=release/next", expected: changedBranch },
		{ option: "--setup=third", expected: changedSetup },
		{ option: "--regression=lint=biome ci", expected: changedMap },
	];

	for (const { option, expected } of caseList) {
		const before = JSON.parse(await readBoundState(home)).updated_at;

		const project = await mustBind(home.path, [...api, option]);

		assert.deepEqual(
			readList(await readBoundState(home)),
			[expected, other],
			option,
		);
		assert.deepEqual(
			project.state,
			JSON.parse(await readBoundState(home)),
			option,
		);
		assert.ok(project.state.updated_at >= before, option);
	}
});

test("edge: refuses another repository for a binding and changes nothing", async () => {
	await using home = await createBindable();
	await addRepository(home.path, "web");
	await mustBind(home.path, [...api, "--ref-base=main"]);
	const before = await readBoundState(home);

	for (const optionList of [[], ["--ref-base=main"], ["--ref-base=absent"]]) {
		const result = await bind(home.path, [
			projectName,
			"repository",
			"api",
			"local/web",
			...optionList,
		]);

		assertBindRefused(result, {
			code: "error.project.binding.immutable",
			detail: { binding: "api" },
			status: 1,
		});
		assert.equal(await readBoundState(home), before);
	}
});

test("edge: changes a binding without --ref-base without asking git", async () => {
	await using home = await createBindable();
	await mustBind(home.path, [...api, "--ref-base=main"]);
	await removePath(locateRemote(home.path, "api"));

	await mustBind(home.path, [...api, "--setup=third"]);

	const [binding] = readList(await readBoundState(home));
	assert.deepEqual(binding.setup, ["third"]);
	assert.equal(binding.ref_base, "main");
});
