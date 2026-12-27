import assert from "node:assert/strict";
import { test } from "node:test";
import { createHome, runAtHome } from "./support/home.ts";

const valueMissing = "error.cli.option.value_missing";
const commandUnknown = "error.cli.command.unknown";
const optionUnknown = "error.cli.option.unknown";
const optionRepeated = "error.cli.option.repeated";

const assertFirst = (argumentList: string[], code: string) => {
	using home = createHome();
	const result = runAtHome(home.path, ["--json", ...argumentList]);
	assert.equal(result.status, 2, result.stderr);
	assert.equal(result.stdout, "");
	assert.equal(JSON.parse(result.stderr).code, code, result.stderr);
};

test("prints a missing value before an unknown command", () => {
	assertFirst(["repository", "nope", "--config"], valueMissing);
});

test("edge: prints an unknown command before an unknown option", () => {
	assertFirst(["repository", "nope", "--unknown"], commandUnknown);
});

test("edge: prints an unknown option before a repeated option", () => {
	assertFirst(["--json", "--unknown"], optionUnknown);
});

test("edge: prints a repeated option before a missing argument", () => {
	assertFirst(["repository", "get", "--json"], optionRepeated);
});

test("edge: prints an unknown option before a missing argument", () => {
	assertFirst(["repository", "get", "--unknown"], optionUnknown);
});

test("edge: prints a word too many before a wrong form", () => {
	assertFirst(
		["repository", "get", "..", "word"],
		"error.cli.argument.unexpected",
	);
});
