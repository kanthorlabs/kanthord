import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { parseArgs } from "node:util";
import { z } from "zod";
import { BranchName, branchRule, directoryNameOf } from "./branch.ts";

interface Step {
	command: string;
	argumentList: string[];
	directory: string;
}

const usage = "Usage: node --run worktree -- <type>/#<issueNumber>-<alias>";
const hookFile = join(".husky", "_", "pre-push");
const usageCode = 2;
const failureCode = 1;
const errorStream = 2;

const Argument = z.tuple([z.string()]);

const refuse = (message: string, code: number): never => {
	console.error(message);
	process.exit(code);
};

const isRun = (step: Step): boolean => {
	try {
		execFileSync(step.command, step.argumentList, {
			cwd: step.directory,
			stdio: ["ignore", errorStream, errorStream],
		});
		return true;
	} catch {
		return false;
	}
};

const commonDirectoryOf = (): string =>
	execFileSync(
		"git",
		["rev-parse", "--path-format=absolute", "--git-common-dir"],
		{ encoding: "utf8" },
	).trim();

const parsed = Argument.safeParse(
	parseArgs({ allowPositionals: true }).positionals,
);
const name = parsed.success ? parsed.data[0] : refuse(usage, usageCode);

if (!BranchName.safeParse(name).success) {
	refuse(`Branch name "${name}" ${branchRule}`, failureCode);
}

const root = dirname(commonDirectoryOf());
const directory = join(root, ".dev", directoryNameOf(name));

if (
	!isRun({
		command: "git",
		argumentList: ["fetch", "--quiet", "origin", "main"],
		directory: root,
	})
) {
	refuse(
		"The worktree is not made: git cannot fetch main from origin.",
		failureCode,
	);
}

if (
	!isRun({
		command: "git",
		argumentList: [
			"worktree",
			"add",
			"--quiet",
			"-b",
			name,
			directory,
			"origin/main",
		],
		directory: root,
	})
) {
	refuse(
		`The worktree is not made: git cannot add ${directory} on a new branch ${name}.`,
		failureCode,
	);
}

const isReady =
	isRun({
		command: "pnpm",
		argumentList: ["install", "--frozen-lockfile", "--prefer-offline"],
		directory,
	}) && existsSync(join(directory, hookFile));

if (!isReady) {
	isRun({
		command: "git",
		argumentList: ["worktree", "remove", "--force", directory],
		directory: root,
	});
	isRun({
		command: "git",
		argumentList: ["branch", "--quiet", "-D", name],
		directory: root,
	});
	refuse(
		`The worktree is removed: pnpm install did not install it with its git hooks in ${directory}.`,
		failureCode,
	);
}

console.log(directory);
