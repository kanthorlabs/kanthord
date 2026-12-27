import assert from "node:assert/strict";
import { test } from "node:test";
import { createHome, runAtHome } from "./support/home.ts";

type FailureParams = { code: string; detail: Record<string, string> };

const runIsolated = (argumentList: string[]) => {
	using home = createHome();
	return runAtHome(home.path, argumentList);
};

const assertDetail = (argumentList: string[], params: FailureParams) => {
	const result = runIsolated(["--json", ...argumentList]);
	assert.equal(result.status, 2, result.stderr);
	assert.equal(result.stdout, "");
	const failure = JSON.parse(result.stderr);
	assert.equal(failure.code, params.code, result.stderr);
	assert.deepEqual(failure.detail, params.detail, result.stderr);
};

test("prints the usage on stderr for a first word without its second", () => {
	const usage = runIsolated(["--help"]).stdout;
	for (const flag of ["repository list", "--config", "--help", "--json"]) {
		assert.ok(usage.includes(flag), usage);
	}
	for (const argumentList of [["repository"], ["repository", "--json"]]) {
		const result = runIsolated(argumentList);
		assert.equal(result.status, 2, result.stderr);
		assert.equal(result.stderr, usage);
		assert.equal(result.stdout, "");
	}
});

test("edge: names both words of an unknown second word", () => {
	const code = "error.cli.command.unknown";
	const detail = { command: "repository nope" };
	assertDetail(["repository", "nope"], { code, detail });
	assertDetail(["repository", "nope", "word", "--unknown"], { code, detail });
});

test("edge: names the word after repository list", () => {
	assertDetail(["repository", "list", "word", "other"], {
		code: "error.cli.argument.unexpected",
		detail: { argument: "word" },
	});
});

test("edge: reports an unknown option before the usage and before a word too many", () => {
	const code = "error.cli.option.unknown";
	const detail = { option: "--unknown" };
	assertDetail(["repository", "--unknown", "list"], { code, detail });
	assertDetail(["repository", "list", "word", "--unknown"], { code, detail });
});

test("edge: prints the usage for --help with a word too many", () => {
	const result = runIsolated(["repository", "list", "word", "--help"]);
	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stderr, "");
});
