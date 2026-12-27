import assert from "node:assert/strict";
import { test } from "node:test";
import { runCommand } from "./support/command.ts";

type FailureParams = { code: string; detail: Record<string, string> };

const assertDetail = (argumentList: string[], params: FailureParams) => {
	const { code, detail } = params;
	const result = runCommand(argumentList);
	assert.equal(result.status, 2, result.stderr);
	const failure = JSON.parse(result.stderr);
	assert.equal(failure.code, code, result.stderr);
	assert.deepEqual(failure.detail, detail, result.stderr);
};

test("names the unknown command in detail", () => {
	assertDetail(["--json", "unknown"], {
		code: "error.cli.command.unknown",
		detail: { command: "unknown" },
	});
});

test("edge: names only the first of two unknown words", () => {
	assertDetail(["--json", "first", "second"], {
		code: "error.cli.command.unknown",
		detail: { command: "first" },
	});
});

test("edge: names an unknown option as it was written", () => {
	const code = "error.cli.option.unknown";
	assertDetail(["--json", "--unknown"], {
		code,
		detail: { option: "--unknown" },
	});
	assertDetail(["--json", "-x"], { code, detail: { option: "-x" } });
	assertDetail(["--json", "--config=config.json"], {
		code,
		detail: {
			option: "--config=config.json",
		},
	});
	assertDetail(["--json", "--store", "file:///tmp/store"], {
		code,
		detail: {
			option: "--store",
		},
	});
	assertDetail(["--unknown", "word", "--json"], {
		code,
		detail: { option: "--unknown" },
	});
});

test("edge: names the option that is repeated", () => {
	const code = "error.cli.option.repeated";
	assertDetail(["--json", "--json"], { code, detail: { option: "--json" } });
	assertDetail(["--version", "--json", "--version"], {
		code,
		detail: {
			option: "--version",
		},
	});
});
