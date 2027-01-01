import { mkdtempDisposable, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { runProgram } from "./process/run.ts";

const check = resolve(import.meta.dirname, "..", "..", "checks", "commit.ts");

export const runCommitCheck = (argumentList: string[]) =>
	runProgram("node", [check, ...argumentList]);

export const checkMessage = async (message: string) => {
	await using directory = await mkdtempDisposable(join(tmpdir(), "commit-"));
	const file = join(directory.path, "COMMIT_EDITMSG");
	await writeFile(file, message);
	return await runCommitCheck([file]);
};
