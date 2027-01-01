import assert from "node:assert/strict";
import { test } from "node:test";
import { createHome, runAtHome } from "./support/home.ts";

type HiddenParams = { code: string; detail: Record<string, string> };

const address = "https://user:secret@github.com/acme/api";

const commandUnknown = {
	code: "error.cli.command.unknown",
	detail: { command: "" },
};

const argumentUnexpected = {
	code: "error.cli.argument.unexpected",
	detail: { argument: "" },
};

const optionUnknown = {
	code: "error.cli.option.unknown",
	detail: { option: "" },
};

const assertHidden = async (argumentList: string[], params: HiddenParams) => {
	await using home = await createHome();
	const json = await runAtHome(home.path, ["--json", ...argumentList]);
	assert.equal(json.status, 2, json.stderr);
	assert.equal(json.stdout, "");
	assert.equal(json.stderr.includes("secret"), false, json.stderr);
	const failure = JSON.parse(json.stderr);
	assert.equal(failure.code, params.code, json.stderr);
	assert.deepEqual(failure.detail, params.detail, json.stderr);

	const text = await runAtHome(home.path, argumentList);
	assert.equal(text.status, 2, text.stderr);
	assert.equal(text.stdout, "");
	assert.equal(text.stderr.includes("secret"), false, text.stderr);
	assert.equal(text.stderr.split(": ")[0], params.code, text.stderr);
};

test("hides an address that is a second argument", async () => {
	await assertHidden(
		["repository", "get", "acme/api", address],
		argumentUnexpected,
	);
});

test("edge: hides an address that is the first or the second word", async () => {
	await assertHidden([address], commandUnknown);
	await assertHidden(["repository", address], commandUnknown);
});

test("edge: hides an option that is no name before its first =", async () => {
	await assertHidden(["--tok:en=secret"], optionUnknown);
});

test("edge: hides an argument with a = or a @", async () => {
	for (const word of ["token=secret", "user@secret"]) {
		await assertHidden(
			["repository", "get", "acme/api", word],
			argumentUnexpected,
		);
	}
});

test("edge: hides a first word with a = or a space", async () => {
	await assertHidden(["token=secret"], commandUnknown);
	await assertHidden(["my secret"], commandUnknown);
});
