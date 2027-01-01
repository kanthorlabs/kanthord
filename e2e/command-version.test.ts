import assert from "node:assert/strict";
import { test } from "node:test";
import { manifest, runCommand } from "./support/command.ts";

test("prints the version of package.json", async () => {
	const result = await runCommand(["--version"]);
	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stdout, `${manifest.version}\n`);
	assert.equal(result.stderr, "");
});
