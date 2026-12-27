import assert from "node:assert/strict";
import { test } from "node:test";
import { createHome, runAtHome } from "./support/home.ts";

type FailureParams = { code: string; argument: string };

const assertRefused = (argumentList: string[], params: FailureParams) => {
	using home = createHome();
	const result = runAtHome(home.path, ["--json", ...argumentList]);
	assert.equal(result.status, 2, result.stderr);
	assert.equal(result.stdout, "");
	const failure = JSON.parse(result.stderr);
	assert.equal(failure.code, params.code, result.stderr);
	assert.deepEqual(
		failure.detail,
		{ argument: params.argument },
		result.stderr,
	);
};

test("refuses repository get without its argument", () => {
	assertRefused(["repository", "get"], {
		code: "error.cli.argument.missing",
		argument: "repository",
	});
});

test("edge: names the second argument", () => {
	const params = { code: "error.cli.argument.unexpected", argument: "word" };
	assertRefused(["repository", "get", "acme/api", "word", "other"], params);
	assertRefused(["repository", "get", "../x", "word"], params);
});

test("edge: refuses an argument with a wrong form", () => {
	for (const name of [
		"acme/..",
		"../x",
		"acme/.",
		"./x",
		"acme",
		"acme/",
		"/api",
		"acme/api/more",
		"Acme/api",
		"acme/API",
		"acme/a b",
		"acme/a+b",
		"acme/api\n",
		"",
	]) {
		assertRefused(["repository", "get", name], {
			code: "error.cli.argument.invalid",
			argument: "repository",
		});
	}
});

test("edge: accepts every character of a name and dots inside a part", () => {
	using home = createHome();
	for (const name of [".a/b.", ".../..a", "a-b_c.9/0"]) {
		const result = runAtHome(home.path, ["--json", "repository", "get", name]);
		assert.equal(result.status, 1, result.stderr);
		const failure = JSON.parse(result.stderr);
		assert.equal(failure.code, "error.config.file.missing", result.stderr);
	}
});
