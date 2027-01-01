import assert from "node:assert/strict";
import { test } from "node:test";
import { runCommand } from "./support/command.ts";

const assertRefused = async (argumentList: string[], code: string) => {
	const result = await runCommand(argumentList);
	assert.equal(result.status, 2, result.stderr);
	assert.equal(result.stdout, "");
	assert.equal(result.stderr.indexOf("\n"), result.stderr.length - 1);
	const failure = JSON.parse(result.stderr);
	assert.deepEqual(Object.keys(failure), ["code", "message", "detail"]);
	assert.equal(failure.code, code);
	assert.equal(typeof failure.message, "string");
	assert.equal(typeof failure.detail, "object");
};

test("prints an unknown command as one JSON object", async () => {
	await assertRefused(["--json", "unknown"], "error.cli.command.unknown");
});

test("edge: prints an unknown option as JSON when --json comes after it", async () => {
	await assertRefused(["--unknown", "--json"], "error.cli.option.unknown");
});

test("edge: prints a repeated option as one JSON object", async () => {
	await assertRefused(["--json", "--json"], "error.cli.option.repeated");
	await assertRefused(
		["--version", "--json", "--version"],
		"error.cli.option.repeated",
	);
});
