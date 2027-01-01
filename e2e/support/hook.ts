import assert from "node:assert/strict";
import { cp, mkdtempDisposable, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { z } from "zod";
import { runProgram } from "./process/run.ts";
import { textByNameSchema, textListSchema, textSchema } from "./schema.ts";

const root = resolve(import.meta.dirname, "..", "..");

const copiedList = [".githooks", "checks/commit.ts"];

const environment = {
	...Object.fromEntries(
		Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_")),
	),
	GIT_CONFIG_GLOBAL: "/dev/null",
	GIT_CONFIG_NOSYSTEM: "1",
};

export const runGit = (folder: string, argumentList: string[]) => {
	const checkedFolder = z.parse(textSchema, folder);
	const checkedArgumentList = z.parse(textListSchema, argumentList);
	return runProgram("git", checkedArgumentList, {
		cwd: checkedFolder,
		environment,
	});
};

export const mustRunGit = async (folder: string, argumentList: string[]) => {
	const checkedFolder = z.parse(textSchema, folder);
	const checkedArgumentList = z.parse(textListSchema, argumentList);
	const result = await runGit(checkedFolder, checkedArgumentList);
	assert.equal(result.status, 0, result.stderr);
	return result.stdout;
};

export const writeText = async (
	folder: string,
	textByFile: Record<string, string>,
) => {
	const checkedFolder = z.parse(textSchema, folder);
	const checkedTextByFile = z.parse(textByNameSchema, textByFile);
	for (const [file, text] of Object.entries(checkedTextByFile)) {
		await writeFile(join(checkedFolder, file), text);
	}
};

export const stageText = async (
	folder: string,
	textByFile: Record<string, string>,
) => {
	const checkedFolder = z.parse(textSchema, folder);
	const checkedTextByFile = z.parse(textByNameSchema, textByFile);
	await writeText(checkedFolder, checkedTextByFile);
	await mustRunGit(checkedFolder, [
		"add",
		"--",
		...Object.keys(checkedTextByFile),
	]);
};

export const commit = (folder: string, subject: string) => {
	const checkedFolder = z.parse(textSchema, folder);
	const checkedSubject = z.parse(textSchema, subject);
	return runGit(checkedFolder, ["commit", "--message", checkedSubject]);
};

export const readSubject = async (folder: string) => {
	const checkedFolder = z.parse(textSchema, folder);
	const output = await mustRunGit(checkedFolder, ["log", "-1", "--format=%s"]);
	return output.trim();
};

export const readText = (folder: string, file: string) => {
	const checkedFolder = z.parse(textSchema, folder);
	const checkedFile = z.parse(textSchema, file);
	return readFile(join(checkedFolder, checkedFile), "utf8");
};

export const firstSubject = "chore: start the repository";

export const makeRepository = async (
	checkStatic: string,
	textByFile: Record<string, string> = {},
) => {
	const checkedCheckStatic = z.parse(textSchema, checkStatic);
	const checkedTextByFile = z.parse(textByNameSchema, textByFile);
	const directory = await mkdtempDisposable(join(tmpdir(), "hook-"));
	await mustRunGit(directory.path, ["init", "--quiet"]);
	for (const path of copiedList) {
		await cp(join(root, path), join(directory.path, path), { recursive: true });
	}
	const manifest = {
		type: "module",
		scripts: { "check:static": checkedCheckStatic },
	};
	await writeText(directory.path, {
		"package.json": JSON.stringify(manifest),
		...checkedTextByFile,
	});
	await mustRunGit(directory.path, ["config", "user.name", "Someone"]);
	await mustRunGit(directory.path, [
		"config",
		"user.email",
		"someone@example.com",
	]);
	await mustRunGit(directory.path, ["add", "--all"]);
	await mustRunGit(directory.path, ["commit", "--quiet", "-m", firstSubject]);
	await mustRunGit(directory.path, ["config", "core.hooksPath", ".githooks"]);
	return directory;
};
