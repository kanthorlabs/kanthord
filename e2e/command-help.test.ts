import assert from "node:assert/strict";
import { test } from "node:test";
import { runCommand } from "./support/command.ts";

const flagList = ["--help", "--version", "--json"];

test("prints the usage with every option", async () => {
	const result = await runCommand(["--help"]);
	assert.equal(result.status, 0, result.stderr);
	for (const flag of flagList) {
		assert.ok(result.stdout.includes(flag), result.stdout);
	}
	assert.equal(result.stderr, "");
});

test("edge: a call without arguments prints the usage on stderr", async () => {
	const result = await runCommand([]);
	assert.equal(result.status, 2);
	assert.equal(result.stderr, (await runCommand(["--help"])).stdout);
	assert.equal(result.stdout, "");
});
