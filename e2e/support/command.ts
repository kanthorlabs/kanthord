import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { runProgram } from "./process/run.ts";

const root = resolve(import.meta.dirname, "..", "..");

export const manifest = JSON.parse(
	await readFile(join(root, "package.json"), "utf8"),
);

export const commandPath = join(root, manifest.bin.kanthord);

export const runCommand = (argumentList: string[]) =>
	runProgram(commandPath, argumentList);
