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

test("replaces each given property and keeps the others and the place", () => {
	using home = createBindable();
	addBranch(locateRemote(home.path, "api"), "release/next");
	mustBind(home.path, [...api, ...storedOption]);
	mustBind(home.path, [...web, "--ref-base=main"]);
	assert.deepEqual(readList(readBoundState(home)), [stored, other]);
	const changedBranch = { ...stored, ref_base: "release/next" };
	const changedSetup = { ...changedBranch, setup: ["third"] };
	const changedMap = { ...changedSetup, regression: { lint: "biome ci" } };
	const caseList = [
		{ option: "--ref-base=release/next", expected: changedBranch },
		{ option: "--setup=third", expected: changedSetup },
		{ option: "--regression=lint=biome ci", expected: changedMap },
	];

	for (const { option, expected } of caseList) {
		const before = JSON.parse(readBoundState(home)).updated_at;

		const project = mustBind(home.path, [...api, option]);

		assert.deepEqual(readList(readBoundState(home)), [expected, other], option);
		assert.deepEqual(project.state, JSON.parse(readBoundState(home)), option);
		assert.ok(project.state.updated_at >= before, option);
	}
});

test("edge: refuses another repository for a binding and changes nothing", () => {
	using home = createBindable();
	addRepository(home.path, "web");
	mustBind(home.path, [...api, "--ref-base=main"]);
	const before = readBoundState(home);

	for (const optionList of [[], ["--ref-base=main"], ["--ref-base=absent"]]) {
		const result = bind(home.path, [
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
		assert.equal(readBoundState(home), before);
	}
});

test("edge: changes a binding without --ref-base without asking git", async () => {
	using home = createBindable();
	mustBind(home.path, [...api, "--ref-base=main"]);
	await removePath(locateRemote(home.path, "api"));

	mustBind(home.path, [...api, "--setup=third"]);

	const [binding] = readList(readBoundState(home));
	assert.deepEqual(binding.setup, ["third"]);
	assert.equal(binding.ref_base, "main");
});
