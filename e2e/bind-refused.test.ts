import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import {
	assertBindRefused,
	bind,
	bindApi,
	createBindable,
	projectName,
	readBoundState,
} from "./support/bind.ts";
import { locateRecord, locateStore, writeText } from "./support/home.ts";
import { locateProject } from "./support/project.ts";

const api = [projectName, "repository", "api", "local/api"];

const unknownId = "project_01a2a0a9-8db5-7000-8000-000000000001";

type UsageParams = { code: string; detail: Record<string, string> };

const assertUsage = async (
	argumentList: string[],
	{ code, detail }: UsageParams,
) => {
	await using home = await createBindable();
	const before = await readBoundState(home);

	const result = await bind(home.path, argumentList);

	assertBindRefused(result, { code, detail, status: 2 });
	assert.equal(await readBoundState(home), before);
};

const assertOption = async (option: string, valueList: string[]) => {
	const baseList = option === "--ref-base" ? [] : ["--ref-base=main"];
	for (const value of valueList) {
		await assertUsage([...api, ...baseList, `${option}=${value}`], {
			code: "error.cli.option.invalid",
			detail: { option },
		});
	}
};

test("refuses a new binding without --ref-base", async () => {
	await assertUsage([...api, "--setup=first", "--regression=check=true"], {
		code: "error.cli.option.missing",
		detail: { option: "--ref-base" },
	});
});

test("edge: names the argument that is missing", async () => {
	const nameList = ["project", "kind", "binding", "repository"];
	for (const [count, argument] of nameList.entries()) {
		await assertUsage(api.slice(0, count), {
			code: "error.cli.argument.missing",
			detail: { argument },
		});
	}
});

test("edge: names the argument with a wrong form", async () => {
	const caseList = [
		{ index: 0, argument: "project", valueList: ["project_nope", "a/b"] },
		{ index: 1, argument: "kind", valueList: ["LLM", "Repository", "repo"] },
		{ index: 2, argument: "binding", valueList: ["Api", "a--b", "a_b"] },
		{ index: 3, argument: "repository", valueList: ["api", "Local/api"] },
	].flatMap(({ index, argument, valueList }) =>
		valueList.map((value) => ({ argument, given: api.with(index, value) })),
	);
	for (const { argument, given } of caseList) {
		await assertUsage(given, {
			code: "error.cli.argument.invalid",
			detail: { argument },
		});
	}
});

test("edge: refuses a --ref-base that is no branch name", async () => {
	await assertOption("--ref-base", [
		"a b",
		"-x",
		"a..b",
		"a.lock",
		"/a",
		"a@{b",
	]);
});

test("edge: refuses a --setup that is not one line", async () => {
	await assertOption("--setup", ["a\nb", "a\r"]);
	await assertUsage(
		[...api, "--ref-base=main", "--setup=first", "--setup=a\nb"],
		{
			code: "error.cli.option.invalid",
			detail: { option: "--setup" },
		},
	);
});

test("edge: refuses a --regression of another form and a key twice", async () => {
	await assertOption("--regression", [
		"check",
		"=true",
		"check=",
		"Check=true",
		"a b=true",
		"check=a\nb",
	]);
	await assertUsage([...api, "--regression=check=a", "--regression=check=b"], {
		code: "error.cli.option.invalid",
		detail: { option: "--regression" },
	});
});

test("edge: refuses an option without its value and --ref-base twice", async () => {
	const caseList = ["--ref-base", "--setup", "--regression"].flatMap((option) =>
		[[option], [`${option}=`], [option, ""]].map((tail) => ({ option, tail })),
	);
	for (const { option, tail } of caseList) {
		await assertUsage([...api, ...tail], {
			code: "error.cli.option.value_missing",
			detail: { option },
		});
	}
	await assertUsage([...api, "--ref-base=main", "--ref-base=main"], {
		code: "error.cli.option.repeated",
		detail: { option: "--ref-base" },
	});
});

test("edge: refuses a project and a repository that the store does not have", async () => {
	await using home = await createBindable();
	const before = await readBoundState(home);

	for (const project of [unknownId, "nothing"]) {
		const result = await bind(home.path, api.with(0, project));

		assertBindRefused(result, {
			code: "error.store.project.unknown",
			detail: { project },
			status: 1,
		});
	}
	const result = await bind(home.path, api.with(3, "local/nothing"));

	assertBindRefused(result, {
		code: "error.store.repository.unknown",
		detail: { repository: "local/nothing" },
		status: 1,
	});
	assert.equal(await readBoundState(home), before);
});

test("edge: refuses a broken project and a broken repository", async () => {
	await using home = await createBindable();
	const store = locateStore(home.path);
	const stateFile = join(locateProject(home.path, home.id), "state.json");
	const recordFile = locateRecord(store, "local/api");
	const before = await readBoundState(home);
	await writeText(recordFile, "junk\n");

	assertBindRefused(await bindApi(home.path, ["--ref-base=main"]), {
		code: "error.repository.record.unreadable",
		detail: { file: recordFile },
		status: 1,
	});
	assert.equal(await readBoundState(home), before);

	await writeText(stateFile, "junk\n");

	assertBindRefused(await bind(home.path, api.with(0, home.id)), {
		code: "error.project.record.unreadable",
		detail: { file: stateFile },
		status: 1,
	});
	assert.equal(await readBoundState(home), "junk\n");
});
