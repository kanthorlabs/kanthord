import assert from "node:assert/strict";
import { mkdtempDisposable, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { runProgram } from "./process/run.ts";

const check = resolve(
	import.meta.dirname,
	"..",
	"..",
	"checks",
	"pull-request-body.ts",
);

export const headingList = [
	"## Conclusion",
	"## One-way decisions",
	"## Data structures",
	"## Details",
];

export const codeBlock = ["```json", '{ "name": "kanthord" }', "```"].join(
	"\n",
);

export const writePart = (heading: string, text = "None") =>
	`${heading}\n${text}\n`;

export const writeBody = (textByHeading: Record<string, string> = {}) =>
	headingList
		.map((heading) => writePart(heading, textByHeading[heading]))
		.join("\n");

export const runBodyCheck = (argumentList: string[]) =>
	runProgram("node", [check, ...argumentList]);

export const checkBody = async (
	body: string,
	pathText = "src/command.ts\n",
) => {
	await using directory = await mkdtempDisposable(join(tmpdir(), "body-"));
	const bodyFile = join(directory.path, "body");
	const pathFile = join(directory.path, "path");
	await writeFile(bodyFile, body);
	await writeFile(pathFile, pathText);
	return await runBodyCheck([bodyFile, pathFile]);
};

type BodyResult = Awaited<ReturnType<typeof runBodyCheck>>;

export const assertAccepted = (result: BodyResult) => {
	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stdout, "");
	assert.equal(result.stderr, "");
};

export const assertRefused = (result: BodyResult, ruleCount = 1) => {
	assert.equal(result.status, 1, result.stderr);
	assert.equal(result.stdout, "");
	const lineList = result.stderr.split("\n");
	assert.equal(lineList.pop(), "", result.stderr);
	assert.equal(lineList.length, ruleCount, result.stderr);
	assert.ok(
		lineList.every((line) => line.startsWith("pull-request-body: ")),
		result.stderr,
	);
};
