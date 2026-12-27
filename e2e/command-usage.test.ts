import assert from "node:assert/strict";
import { test } from "node:test";
import { manifest } from "./support/command.ts";
import { createHome, runAtHome } from "./support/home.ts";

const runIsolated = (argumentList: string[]) => {
	using home = createHome();
	return runAtHome(home.path, argumentList);
};

test("prints the usage with both commands for repository get --help", () => {
	const result = runIsolated(["repository", "get", "--help"]);

	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stderr, "");
	for (const command of ["repository list", "repository get <repository>"]) {
		assert.ok(result.stdout.includes(command), result.stdout);
	}
});

test("edge: prints the usage for --help with a wrong argument", () => {
	for (const argumentList of [["../x"], ["acme/api", "word"]]) {
		const result = runIsolated([
			"repository",
			"get",
			...argumentList,
			"--help",
		]);
		assert.equal(result.status, 0, result.stderr);
		assert.equal(result.stderr, "");
	}
});

test("edge: prints the version for repository get without its argument", () => {
	const result = runIsolated(["repository", "get", "--version"]);

	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stdout, `${manifest.version}\n`);
});

test("edge: reports an error that comes before --help", () => {
	const caseList = [
		{
			argumentList: ["repository", "get", "--unknown"],
			code: "error.cli.option.unknown",
		},
		{
			argumentList: ["repository", "nope"],
			code: "error.cli.command.unknown",
		},
		{ argumentList: ["--help"], code: "error.cli.option.repeated" },
		{ argumentList: ["--config"], code: "error.cli.option.value_missing" },
	];
	for (const { argumentList, code } of caseList) {
		const result = runIsolated(["--json", "--help", ...argumentList]);
		assert.equal(result.status, 2, result.stderr);
		assert.equal(result.stdout, "");
		assert.equal(JSON.parse(result.stderr).code, code, result.stderr);
	}
});
