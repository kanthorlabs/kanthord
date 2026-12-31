import { spawnSync } from "node:child_process";
import { mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { childLimit } from "./limit.ts";

const check = resolve(import.meta.dirname, "..", "..", "checks", "commit.ts");

export const runCommitCheck = (argumentList: string[]) =>
	spawnSync("node", [check, ...argumentList], {
		encoding: "utf8",
		timeout: childLimit,
	});

export const checkMessage = (message: string) => {
	using directory = mkdtempDisposableSync(join(tmpdir(), "commit-"));
	const file = join(directory.path, "COMMIT_EDITMSG");
	writeFileSync(file, message);
	return runCommitCheck([file]);
};
