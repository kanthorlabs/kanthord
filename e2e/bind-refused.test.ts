import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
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
import { locateRecord, locateStore } from "./support/home.ts";
import { locateProject } from "./support/project.ts";

const api = [projectName, "repository", "api", "local/api"];

const unknownId = "project_01a2a0a9-8db5-7000-8000-000000000001";

type UsageParams = { code: string; detail: Record<string, string> };

const assertUsage = (argumentList: string[], { code, detail }: UsageParams) => {
	using home = createBindable();
	const before = readBoundState(home);

	const result = bind(home.path, argumentList);

	assertBindRefused(result, { code, detail, status: 2 });
	assert.equal(readBoundState(home), before);
};

const assertOption = (option: string, valueList: string[]) => {
	const baseList = option === "--ref-base" ? [] : ["--ref-base=main"];
	for (const value of valueList) {
		assertUsage([...api, ...baseList, `${option}=${value}`], {
			code: "error.cli.option.invalid",
			detail: { option },
		});
	}
};

test("refuses a new binding without --ref-base", () => {
	assertUsage([...api, "--setup=first", "--regression=check=true"], {
		code: "error.cli.option.missing",
		detail: { option: "--ref-base" },
	});
});

test("edge: names the argument that is missing", () => {
	const nameList = ["project", "kind", "binding", "repository"];
	for (const [count, argument] of nameList.entries()) {
		assertUsage(api.slice(0, count), {
			code: "error.cli.argument.missing",
			detail: { argument },
		});
	}
});

test("edge: names the argument with a wrong form", () => {
	const caseList = [
		{ index: 0, argument: "project", valueList: ["project_nope", "a/b"] },
		{ index: 1, argument: "kind", valueList: ["LLM", "Repository", "repo"] },
		{ index: 2, argument: "binding", valueList: ["Api", "a--b", "a_b"] },
		{ index: 3, argument: "repository", valueList: ["api", "Local/api"] },
	].flatMap(({ index, argument, valueList }) =>
		valueList.map((value) => ({ argument, given: api.with(index, value) })),
	);
	for (const { argument, given } of caseList) {
		assertUsage(given, {
			code: "error.cli.argument.invalid",
			detail: { argument },
		});
	}
});

test("edge: refuses a --ref-base that is no branch name", () => {
	assertOption("--ref-base", ["a b", "-x", "a..b", "a.lock", "/a", "a@{b"]);
});

test("edge: refuses a --setup that is not one line", () => {
	assertOption("--setup", ["a\nb", "a\r"]);
	assertUsage([...api, "--ref-base=main", "--setup=first", "--setup=a\nb"], {
		code: "error.cli.option.invalid",
		detail: { option: "--setup" },
	});
});

test("edge: refuses a --regression of another form and a key twice", () => {
	assertOption("--regression", [
		"check",
		"=true",
		"check=",
		"Check=true",
		"a b=true",
		"check=a\nb",
	]);
	assertUsage([...api, "--regression=check=a", "--regression=check=b"], {
		code: "error.cli.option.invalid",
		detail: { option: "--regression" },
	});
});

test("edge: refuses an option without its value and --ref-base twice", () => {
	const caseList = ["--ref-base", "--setup", "--regression"].flatMap((option) =>
		[[option], [`${option}=`], [option, ""]].map((tail) => ({ option, tail })),
	);
	for (const { option, tail } of caseList) {
		assertUsage([...api, ...tail], {
			code: "error.cli.option.value_missing",
			detail: { option },
		});
	}
	assertUsage([...api, "--ref-base=main", "--ref-base=main"], {
		code: "error.cli.option.repeated",
		detail: { option: "--ref-base" },
	});
});

test("edge: refuses a project and a repository that the store does not have", () => {
	using home = createBindable();
	const before = readBoundState(home);

	for (const project of [unknownId, "nothing"]) {
		const result = bind(home.path, api.with(0, project));

		assertBindRefused(result, {
			code: "error.store.project.unknown",
			detail: { project },
			status: 1,
		});
	}
	const result = bind(home.path, api.with(3, "local/nothing"));

	assertBindRefused(result, {
		code: "error.store.repository.unknown",
		detail: { repository: "local/nothing" },
		status: 1,
	});
	assert.equal(readBoundState(home), before);
});

test("edge: refuses a broken project and a broken repository", () => {
	using home = createBindable();
	const store = locateStore(home.path);
	const stateFile = join(locateProject(home.path, home.id), "state.json");
	const recordFile = locateRecord(store, "local/api");
	const before = readBoundState(home);
	writeFileSync(recordFile, "junk\n");

	assertBindRefused(bindApi(home.path, ["--ref-base=main"]), {
		code: "error.repository.record.unreadable",
		detail: { file: recordFile },
		status: 1,
	});
	assert.equal(readBoundState(home), before);

	writeFileSync(stateFile, "junk\n");

	assertBindRefused(bind(home.path, api.with(0, home.id)), {
		code: "error.project.record.unreadable",
		detail: { file: stateFile },
		status: 1,
	});
	assert.equal(readBoundState(home), "junk\n");
});
