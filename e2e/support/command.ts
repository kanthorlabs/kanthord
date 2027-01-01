import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { z } from "zod";
import { runProgram } from "./process/run.ts";
import { textListSchema } from "./schema.ts";

const root = resolve(import.meta.dirname, "..", "..");

export const manifest = JSON.parse(
	await readFile(join(root, "package.json"), "utf8"),
);

export const commandPath = join(root, manifest.bin.kanthord);

export const runCommand = (argumentList: string[]) => {
	const checkedArgumentList = z.parse(textListSchema, argumentList);
	return runProgram(commandPath, checkedArgumentList);
};
