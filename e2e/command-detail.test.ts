import assert from "node:assert/strict";
import { test } from "node:test";
import { runCommand } from "./support/command.ts";

type FailureParams = { code: string; detail: Record<string, string> };

const assertDetail = async (argumentList: string[], params: FailureParams) => {
	const { code, detail } = params;
	const result = await runCommand(argumentList);
	assert.equal(result.status, 2, result.stderr);
	const failure = JSON.parse(result.stderr);
	assert.equal(failure.code, code, result.stderr);
	assert.deepEqual(failure.detail, detail, result.stderr);
};

test("names the unknown command in detail", async () => {
	await assertDetail(["--json", "unknown"], {
		code: "error.cli.command.unknown",
		detail: { command: "unknown" },
	});
});

test("edge: names only the first of two unknown words", async () => {
	await assertDetail(["--json", "first", "second"], {
		code: "error.cli.command.unknown",
		detail: { command: "first" },
	});
});

test("edge: names an unknown option without its value", async () => {
	const code = "error.cli.option.unknown";
	await assertDetail(["--json", "--unknown"], {
		code,
		detail: { option: "--unknown" },
	});
	await assertDetail(["--json", "-x"], { code, detail: { option: "-x" } });
	await assertDetail(["--json", "--port=8080"], {
		code,
		detail: {
			option: "--port",
		},
	});
	await assertDetail(["--json", "--store", "file:///tmp/store"], {
		code,
		detail: {
			option: "--store",
		},
	});
	await assertDetail(["--unknown", "word", "--json"], {
		code,
		detail: { option: "--unknown" },
	});
});

test("edge: names the option that is repeated", async () => {
	const code = "error.cli.option.repeated";
	await assertDetail(["--json", "--json"], {
		code,
		detail: { option: "--json" },
	});
	await assertDetail(["--version", "--json", "--version"], {
		code,
		detail: {
			option: "--version",
		},
	});
});
