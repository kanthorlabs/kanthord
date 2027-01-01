import assert from "node:assert/strict";
import { test } from "node:test";
import { runCommand } from "./support/command.ts";

const assertRefused = async (argumentList: string[], code: string) => {
	const result = await runCommand(argumentList);
	assert.equal(result.status, 2, result.stderr);
	assert.equal(result.stdout, "");
	assert.equal(result.stderr.split(": ")[0], code, result.stderr);
	assert.equal(result.stderr.indexOf("\n"), result.stderr.length - 1);
};

test("refuses an unknown command with its code", async () => {
	await assertRefused(["unknown"], "error.cli.command.unknown");
});

test("edge: refuses an unknown option, also one of a later story", async () => {
	for (const argumentList of [
		["--unknown"],
		["--store", "file:///tmp/store"],
		["--port=8080"],
		["-x"],
		["--version", "--unknown"],
	]) {
		await assertRefused(argumentList, "error.cli.option.unknown");
	}
});

test("edge: refuses an option that is given twice", async () => {
	for (const flag of ["--help", "--version", "--json"]) {
		const result = await runCommand([flag, flag]);
		assert.equal(result.status, 2, result.stderr);
		assert.equal(result.stdout, "");
		assert.ok(result.stderr.includes("error.cli.option.repeated"));
	}
});

test("edge: keeps the error on one line when the argument has a line break", async () => {
	await assertRefused(["first\nsecond"], "error.cli.command.unknown");
});
