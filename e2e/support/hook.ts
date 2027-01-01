import assert from "node:assert/strict";
import { cp, mkdtempDisposable, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { runProgram } from "./process/run.ts";

const root = resolve(import.meta.dirname, "..", "..");

const copiedList = [".githooks", "checks/commit.ts"];

const environment = {
	...Object.fromEntries(
		Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_")),
	),
	GIT_CONFIG_GLOBAL: "/dev/null",
	GIT_CONFIG_NOSYSTEM: "1",
};

export const runGit = (folder: string, argumentList: string[]) =>
	runProgram("git", argumentList, { cwd: folder, environment });

export const mustRunGit = async (folder: string, argumentList: string[]) => {
	const result = await runGit(folder, argumentList);
	assert.equal(result.status, 0, result.stderr);
	return result.stdout;
};

export const writeText = async (
	folder: string,
	textByFile: Record<string, string>,
) => {
	for (const [file, text] of Object.entries(textByFile)) {
		await writeFile(join(folder, file), text);
	}
};

export const stageText = async (
	folder: string,
	textByFile: Record<string, string>,
) => {
	await writeText(folder, textByFile);
	await mustRunGit(folder, ["add", "--", ...Object.keys(textByFile)]);
};

export const commit = (folder: string, subject: string) =>
	runGit(folder, ["commit", "--message", subject]);

export const readSubject = async (folder: string) => {
	const output = await mustRunGit(folder, ["log", "-1", "--format=%s"]);
	return output.trim();
};

export const readText = (folder: string, file: string) =>
	readFile(join(folder, file), "utf8");

export const firstSubject = "chore: start the repository";

export const makeRepository = async (
	checkStatic: string,
	textByFile: Record<string, string> = {},
) => {
	const directory = await mkdtempDisposable(join(tmpdir(), "hook-"));
	await mustRunGit(directory.path, ["init", "--quiet"]);
	for (const path of copiedList) {
		await cp(join(root, path), join(directory.path, path), { recursive: true });
	}
	const manifest = {
		type: "module",
		scripts: { "check:static": checkStatic },
	};
	await writeText(directory.path, {
		"package.json": JSON.stringify(manifest),
		...textByFile,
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
