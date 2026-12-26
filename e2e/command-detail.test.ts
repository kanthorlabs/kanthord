import assert from "node:assert/strict";
import { test } from "node:test";
import { runCommand } from "./support/command.ts";

const assertDetail = (
	argumentList: string[],
	code: string,
	detail: Record<string, string>,
) => {
	const result = runCommand(argumentList);
	assert.equal(result.status, 2, result.stderr);
	const failure = JSON.parse(result.stderr);
	assert.equal(failure.code, code, result.stderr);
	assert.deepEqual(failure.detail, detail, result.stderr);
};

test("names the unknown command in detail", () => {
	assertDetail(["--json", "unknown"], "error.cli.command.unknown", {
		command: "unknown",
	});
});

test("edge: names only the first of two unknown words", () => {
	assertDetail(["--json", "first", "second"], "error.cli.command.unknown", {
		command: "first",
	});
});

test("edge: names an unknown option as it was written", () => {
	const code = "error.cli.option.unknown";
	assertDetail(["--json", "--unknown"], code, { option: "--unknown" });
	assertDetail(["--json", "-x"], code, { option: "-x" });
	assertDetail(["--json", "--config=config.json"], code, {
		option: "--config=config.json",
	});
	assertDetail(["--json", "--store", "file:///tmp/store"], code, {
		option: "--store",
	});
	assertDetail(["--unknown", "word", "--json"], code, { option: "--unknown" });
});

test("edge: names the option that is repeated", () => {
	const code = "error.cli.option.repeated";
	assertDetail(["--json", "--json"], code, { option: "--json" });
	assertDetail(["--version", "--json", "--version"], code, {
		option: "--version",
	});
});
