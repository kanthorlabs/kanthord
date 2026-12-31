import assert from "node:assert/strict";
import { type SpawnSyncReturns, spawnSync } from "node:child_process";
import { mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { childLimit } from "./limit.ts";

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
	spawnSync("node", [check, ...argumentList], {
		encoding: "utf8",
		timeout: childLimit,
	});

export const checkBody = (body: string, pathText = "src/command.ts\n") => {
	using directory = mkdtempDisposableSync(join(tmpdir(), "body-"));
	const bodyFile = join(directory.path, "body");
	const pathFile = join(directory.path, "path");
	writeFileSync(bodyFile, body);
	writeFileSync(pathFile, pathText);
	return runBodyCheck([bodyFile, pathFile]);
};

export const assertAccepted = (result: SpawnSyncReturns<string>) => {
	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stdout, "");
	assert.equal(result.stderr, "");
};

export const assertRefused = (
	result: SpawnSyncReturns<string>,
	ruleCount = 1,
) => {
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
