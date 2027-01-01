import { mkdtempDisposable, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { z } from "zod";
import { runProgram } from "./process/run.ts";
import { textListSchema, textSchema } from "./schema.ts";

const check = resolve(import.meta.dirname, "..", "..", "checks", "commit.ts");

export const runCommitCheck = (argumentList: string[]) => {
	const checkedArgumentList = z.parse(textListSchema, argumentList);
	return runProgram("node", [check, ...checkedArgumentList]);
};

export const checkMessage = async (message: string) => {
	const checkedMessage = z.parse(textSchema, message);
	await using directory = await mkdtempDisposable(join(tmpdir(), "commit-"));
	const file = join(directory.path, "COMMIT_EDITMSG");
	await writeFile(file, checkedMessage);
	return await runCommitCheck([file]);
};
