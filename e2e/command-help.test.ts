import assert from "node:assert/strict";
import { test } from "node:test";
import { runCommand } from "./support/command.ts";

const flagList = ["--help", "--version", "--json"];

test("prints the usage with every option", () => {
	const result = runCommand(["--help"]);
	assert.equal(result.status, 0, result.stderr);
	for (const flag of flagList) {
		assert.ok(result.stdout.includes(flag), result.stdout);
	}
	assert.equal(result.stderr, "");
});

test("edge: a call without arguments prints the usage on stderr", () => {
	const result = runCommand([]);
	assert.equal(result.status, 2);
	assert.equal(result.stderr, runCommand(["--help"]).stdout);
	assert.equal(result.stdout, "");
});
