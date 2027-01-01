import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { hasPath } from "./file.ts";
import { locateStore, runAtHome, writeText } from "./home.ts";
import { resultSchema, textSchema } from "./schema.ts";

type Refused = { code: string; detail: Record<string, string | number> };

const refusedSchema = z.object({
	code: textSchema,
	detail: z.record(textSchema, z.union([textSchema, z.number()])),
});

export const projectText = `---
version: 1
name: account-recovery
---

# Account recovery

## Objective

A user can recover an account without contacting support.

## Key Results

- 90% of password resets finish without a support ticket.
- A reset takes less than 2 minutes, from the request to the new password.
`;

export const writeProjectFile = async (home: string, text: string) => {
	const checkedHome = z.parse(textSchema, home);
	const checkedText = z.parse(textSchema, text);
	const path = join(checkedHome, "project.md");
	await writeText(path, checkedText);
	return path;
};

export const createProject = (home: string, file: string) => {
	const checkedHome = z.parse(textSchema, home);
	const checkedFile = z.parse(textSchema, file);
	return runAtHome(checkedHome, ["--json", "project", "create", checkedFile]);
};

export const listProject = async (home: string) => {
	const checkedHome = z.parse(textSchema, home);
	const folder = join(locateStore(checkedHome), "project");
	return (await hasPath(folder)) ? (await readdir(folder)).sort() : [];
};

export const locateProject = (home: string, id: string) => {
	const checkedHome = z.parse(textSchema, home);
	const checkedId = z.parse(textSchema, id);
	return join(locateStore(checkedHome), "project", checkedId);
};

export const readProjectRecord = (home: string, id: string) => {
	const checkedHome = z.parse(textSchema, home);
	const checkedId = z.parse(textSchema, id);
	const folder = locateProject(checkedHome, checkedId);
	return readFile(join(folder, "record.md"), "utf8");
};

export const readProjectState = (home: string, id: string) => {
	const checkedHome = z.parse(textSchema, home);
	const checkedId = z.parse(textSchema, id);
	const folder = locateProject(checkedHome, checkedId);
	return readFile(join(folder, "state.json"), "utf8");
};

export const assertRefused = (
	result: Awaited<ReturnType<typeof createProject>>,
	refused: Refused,
) => {
	const checkedResult = z.parse(resultSchema, result);
	const checkedRefused = z.parse(refusedSchema, refused);
	assert.equal(
		checkedResult.status,
		1,
		`${checkedResult.stderr}${checkedResult.stdout}`,
	);
	assert.equal(checkedResult.stdout, "");
	const failure = JSON.parse(checkedResult.stderr);
	assert.equal(failure.code, checkedRefused.code, checkedResult.stderr);
	assert.deepEqual(failure.detail, checkedRefused.detail, checkedResult.stderr);
};
