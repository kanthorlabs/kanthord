import assert from "node:assert/strict";
import { test } from "node:test";
import { createHome, runAtHome } from "./support/home.ts";

type FailureParams = { code: string; argument: string };

const assertRefused = async (argumentList: string[], params: FailureParams) => {
	await using home = await createHome();
	const result = await runAtHome(home.path, ["--json", ...argumentList]);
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

test("refuses repository get without its argument", async () => {
	await assertRefused(["repository", "get"], {
		code: "error.cli.argument.missing",
		argument: "repository",
	});
});

test("edge: names the second argument", async () => {
	const params = { code: "error.cli.argument.unexpected", argument: "word" };
	await assertRefused(
		["repository", "get", "acme/api", "word", "other"],
		params,
	);
	await assertRefused(["repository", "get", "../x", "word"], params);
});

test("edge: refuses an argument with a wrong form", async () => {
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
		await assertRefused(["repository", "get", name], {
			code: "error.cli.argument.invalid",
			argument: "repository",
		});
	}
});

test("edge: accepts every character of a name and dots inside a part", async () => {
	await using home = await createHome();
	for (const name of [".a/b.", ".../..a", "a-b_c.9/0"]) {
		const result = await runAtHome(home.path, [
			"--json",
			"repository",
			"get",
			name,
		]);
		assert.equal(result.status, 1, result.stderr);
		const failure = JSON.parse(result.stderr);
		assert.equal(failure.code, "error.config.file.missing", result.stderr);
	}
});
