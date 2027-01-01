import assert from "node:assert/strict";
import { test } from "node:test";
import { createHome, runAtHome } from "./support/home.ts";

type FailureParams = { code: string; detail: Record<string, string> };

const runIsolated = async (argumentList: string[]) => {
	await using home = await createHome();
	return await runAtHome(home.path, argumentList);
};

const assertDetail = async (argumentList: string[], params: FailureParams) => {
	const result = await runIsolated(["--json", ...argumentList]);
	assert.equal(result.status, 2, result.stderr);
	assert.equal(result.stdout, "");
	const failure = JSON.parse(result.stderr);
	assert.equal(failure.code, params.code, result.stderr);
	assert.deepEqual(failure.detail, params.detail, result.stderr);
};

test("prints the usage on stderr for a first word without its second", async () => {
	const usage = (await runIsolated(["--help"])).stdout;
	for (const flag of ["repository list", "--config", "--help", "--json"]) {
		assert.ok(usage.includes(flag), usage);
	}
	for (const argumentList of [["repository"], ["repository", "--json"]]) {
		const result = await runIsolated(argumentList);
		assert.equal(result.status, 2, result.stderr);
		assert.equal(result.stderr, usage);
		assert.equal(result.stdout, "");
	}
});

test("edge: names both words of an unknown second word", async () => {
	const code = "error.cli.command.unknown";
	const detail = { command: "repository nope" };
	await assertDetail(["repository", "nope"], { code, detail });
	await assertDetail(["repository", "nope", "word", "--unknown"], {
		code,
		detail,
	});
});

test("edge: names the word after repository list", async () => {
	await assertDetail(["repository", "list", "word", "other"], {
		code: "error.cli.argument.unexpected",
		detail: { argument: "word" },
	});
});

test("edge: reports an unknown option before the usage and before a word too many", async () => {
	const code = "error.cli.option.unknown";
	const detail = { option: "--unknown" };
	await assertDetail(["repository", "--unknown", "list"], { code, detail });
	await assertDetail(["repository", "list", "word", "--unknown"], {
		code,
		detail,
	});
});

test("edge: prints the usage for --help with a word too many", async () => {
	const result = await runIsolated(["repository", "list", "word", "--help"]);
	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stderr, "");
});
