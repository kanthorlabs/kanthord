import { execFileSync, spawnSync } from "node:child_process";
import {
	cpSync,
	mkdtempDisposableSync,
	readFileSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { childLimit } from "./limit.ts";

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
	spawnSync("git", argumentList, {
		cwd: folder,
		env: environment,
		encoding: "utf8",
		timeout: childLimit,
	});

export const mustRunGit = (folder: string, argumentList: string[]) =>
	execFileSync("git", argumentList, {
		cwd: folder,
		env: environment,
		encoding: "utf8",
		stdio: "pipe",
		timeout: childLimit,
	});

export const writeText = (
	folder: string,
	textByFile: Record<string, string>,
) => {
	for (const [file, text] of Object.entries(textByFile)) {
		writeFileSync(join(folder, file), text);
	}
};

export const stageText = (
	folder: string,
	textByFile: Record<string, string>,
) => {
	writeText(folder, textByFile);
	mustRunGit(folder, ["add", "--", ...Object.keys(textByFile)]);
};

export const commit = (folder: string, subject: string) =>
	runGit(folder, ["commit", "--message", subject]);

export const readSubject = (folder: string) =>
	mustRunGit(folder, ["log", "-1", "--format=%s"]).trim();

export const readText = (folder: string, file: string) =>
	readFileSync(join(folder, file), "utf8");

export const firstSubject = "chore: start the repository";

export const makeRepository = (
	checkStatic: string,
	textByFile: Record<string, string> = {},
) => {
	const directory = mkdtempDisposableSync(join(tmpdir(), "hook-"));
	mustRunGit(directory.path, ["init", "--quiet"]);
	for (const path of copiedList) {
		cpSync(join(root, path), join(directory.path, path), { recursive: true });
	}
	const manifest = {
		type: "module",
		scripts: { "check:static": checkStatic },
	};
	writeText(directory.path, {
		"package.json": JSON.stringify(manifest),
		...textByFile,
	});
	mustRunGit(directory.path, ["config", "user.name", "Someone"]);
	mustRunGit(directory.path, ["config", "user.email", "someone@example.com"]);
	mustRunGit(directory.path, ["add", "--all"]);
	mustRunGit(directory.path, ["commit", "--quiet", "-m", firstSubject]);
	mustRunGit(directory.path, ["config", "core.hooksPath", ".githooks"]);
	return directory;
};
