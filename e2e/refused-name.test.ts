import assert from "node:assert/strict";
import { test } from "node:test";
import { createHome, runAtHome } from "./support/home.ts";

type NamedParams = { code: string; detail: Record<string, string> };

const assertNamed = (argumentList: string[], params: NamedParams) => {
	using home = createHome();
	const result = runAtHome(home.path, ["--json", ...argumentList]);
	assert.equal(result.status, 2, result.stderr);
	assert.equal(result.stdout, "");
	const failure = JSON.parse(result.stderr);
	assert.equal(failure.code, params.code, result.stderr);
	assert.deepEqual(failure.detail, params.detail, result.stderr);
};

test("names an unknown second word with the first one", () => {
	assertNamed(["repository", "nope"], {
		code: "error.cli.command.unknown",
		detail: { command: "repository nope" },
	});
});

test("edge: names an argument that is a name", () => {
	for (const argument of ["word", "../x"]) {
		assertNamed(["repository", "get", "acme/api", argument], {
			code: "error.cli.argument.unexpected",
			detail: { argument },
		});
	}
});

test("edge: names an unknown option without its value", () => {
	const code = "error.cli.option.unknown";
	assertNamed(["--port=8080"], { code, detail: { option: "--port" } });
	assertNamed(["--token=secret"], { code, detail: { option: "--token" } });
	assertNamed(["-x"], { code, detail: { option: "-x" } });
	assertNamed(["--json=true"], { code, detail: { option: "--json" } });
});

test("edge: never prints the value of an unknown option", () => {
	using home = createHome();
	for (const argumentList of [
		["--token=secret"],
		["--json", "--token=secret"],
	]) {
		const result = runAtHome(home.path, argumentList);
		assert.equal(result.status, 2, result.stderr);
		assert.equal(result.stdout, "");
		assert.equal(result.stderr.includes("secret"), false, result.stderr);
	}
});
