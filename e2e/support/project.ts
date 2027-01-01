import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { hasPath } from "./file.ts";
import { locateStore, runAtHome, writeText } from "./home.ts";

type Refused = { code: string; detail: Record<string, string | number> };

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
	const path = join(home, "project.md");
	await writeText(path, text);
	return path;
};

export const createProject = (home: string, file: string) =>
	runAtHome(home, ["--json", "project", "create", file]);

export const listProject = async (home: string) => {
	const folder = join(locateStore(home), "project");
	return (await hasPath(folder)) ? (await readdir(folder)).sort() : [];
};

export const locateProject = (home: string, id: string) =>
	join(locateStore(home), "project", id);

export const readProjectRecord = (home: string, id: string) =>
	readFile(join(locateProject(home, id), "record.md"), "utf8");

export const readProjectState = (home: string, id: string) =>
	readFile(join(locateProject(home, id), "state.json"), "utf8");

export const assertRefused = (
	result: Awaited<ReturnType<typeof createProject>>,
	{ code, detail }: Refused,
) => {
	assert.equal(result.status, 1, `${result.stderr}${result.stdout}`);
	assert.equal(result.stdout, "");
	const failure = JSON.parse(result.stderr);
	assert.equal(failure.code, code, result.stderr);
	assert.deepEqual(failure.detail, detail, result.stderr);
};
