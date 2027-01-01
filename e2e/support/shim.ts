import assert from "node:assert/strict";
import { chmod, mkdir, writeFile } from "node:fs/promises";
import { delimiter, join } from "node:path";
import { z } from "zod";
import { runProgram } from "./process/run.ts";

const homeSchema = z.string().min(1);

const logName = "git.log";

export const writeGitShim = async (home: string) => {
	const checkedHome = z.parse(homeSchema, home);
	const found = await runProgram("sh", ["-c", "command -v git"]);
	assert.equal(found.status, 0, found.stderr);
	const folder = join(checkedHome, "shim");
	const shim = join(folder, "git");
	await mkdir(folder, { recursive: true });
	await writeFile(
		shim,
		`#!/bin/sh\necho "$@" >> "${join(checkedHome, logName)}"\nexec "${found.stdout.trim()}" "$@"\n`,
	);
	await chmod(shim, 0o755);
	return { logName, path: `${folder}${delimiter}${process.env.PATH}` };
};
