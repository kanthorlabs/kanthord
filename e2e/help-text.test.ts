import assert from "node:assert/strict";
import { test } from "node:test";
import { runCommand } from "./support/command.ts";

const commandLineList = [
	"repository list List the repositories",
	"repository get <repository> Show one repository",
];

const optionLabelList = ["--config <file>", "--help", "--version", "--json"];

const exitCodeLineList = ["0 Done", "1 Refused or failed", "2 Wrong usage"];

const readLineList = (text: string) =>
	text.split("\n").map((line) =>
		line
			.split(" ")
			.filter((word) => word !== "")
			.join(" "),
	);

test("prints the commands, the options, the exit codes and the forms of an error", async () => {
	const result = await runCommand(["--help"]);

	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stderr, "");
	const lineList = readLineList(result.stdout);
	for (const line of [...commandLineList, ...exitCodeLineList]) {
		assert.ok(lineList.includes(line), result.stdout);
	}
	for (const label of optionLabelList) {
		assert.ok(
			lineList.some((line) => line.startsWith(`${label} `)),
			result.stdout,
		);
	}
	const textForm = lineList.find((line) =>
		line.startsWith("<code>: <message> "),
	);
	assert.ok(textForm?.includes("stderr"), result.stdout);
	const jsonForm = lineList.find(
		(line) => line.startsWith("--json ") && line.includes("JSON object"),
	);
	for (const word of ["code", "message", "detail"]) {
		assert.ok(jsonForm?.includes(word), result.stdout);
	}
});

test("edge: prints the same text on stderr without a whole command", async () => {
	const usage = (await runCommand(["--help"])).stdout;
	for (const argumentList of [[], ["repository"]]) {
		const result = await runCommand(argumentList);
		assert.equal(result.status, 2, result.stderr);
		assert.equal(result.stderr, usage);
		assert.equal(result.stdout, "");
	}
});
