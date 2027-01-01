import assert from "node:assert/strict";
import { mkdtempDisposable, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { z } from "zod";
import { runProgram } from "./process/run.ts";
import {
	resultSchema,
	textByNameSchema,
	textListSchema,
	textSchema,
} from "./schema.ts";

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

export const writePart = (heading: string, text = "None") => {
	const checkedHeading = z.parse(textSchema, heading);
	const checkedText = z.parse(textSchema, text);
	return `${checkedHeading}\n${checkedText}\n`;
};

export const writeBody = (textByHeading: Record<string, string> = {}) => {
	const checkedTextByHeading = z.parse(textByNameSchema, textByHeading);
	return headingList
		.map((heading) => writePart(heading, checkedTextByHeading[heading]))
		.join("\n");
};

export const runBodyCheck = (argumentList: string[]) => {
	const checkedArgumentList = z.parse(textListSchema, argumentList);
	return runProgram("node", [check, ...checkedArgumentList]);
};

export const checkBody = async (
	body: string,
	pathText = "src/command.ts\n",
) => {
	const checkedBody = z.parse(textSchema, body);
	const checkedPathText = z.parse(textSchema, pathText);
	await using directory = await mkdtempDisposable(join(tmpdir(), "body-"));
	const bodyFile = join(directory.path, "body");
	const pathFile = join(directory.path, "path");
	await writeFile(bodyFile, checkedBody);
	await writeFile(pathFile, checkedPathText);
	return await runBodyCheck([bodyFile, pathFile]);
};

type BodyResult = Awaited<ReturnType<typeof runBodyCheck>>;

const ruleCountSchema = z.int().min(0);

export const assertAccepted = (result: BodyResult) => {
	const checkedResult = z.parse(resultSchema, result);
	assert.equal(checkedResult.status, 0, checkedResult.stderr);
	assert.equal(checkedResult.stdout, "");
	assert.equal(checkedResult.stderr, "");
};

export const assertRefused = (result: BodyResult, ruleCount = 1) => {
	const checkedResult = z.parse(resultSchema, result);
	const checkedRuleCount = z.parse(ruleCountSchema, ruleCount);
	assert.equal(checkedResult.status, 1, checkedResult.stderr);
	assert.equal(checkedResult.stdout, "");
	const lineList = checkedResult.stderr.split("\n");
	assert.equal(lineList.pop(), "", checkedResult.stderr);
	assert.equal(lineList.length, checkedRuleCount, checkedResult.stderr);
	assert.ok(
		lineList.every((line) => line.startsWith("pull-request-body: ")),
		checkedResult.stderr,
	);
};
