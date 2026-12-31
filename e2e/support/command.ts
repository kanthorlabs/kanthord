import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { childLimit } from "./limit.ts";

const root = resolve(import.meta.dirname, "..", "..");

export const manifest = JSON.parse(
	readFileSync(join(root, "package.json"), "utf8"),
);

export const commandPath = join(root, manifest.bin.kanthord);

export const runCommand = (argumentList: string[]) =>
	spawnSync(commandPath, argumentList, {
		encoding: "utf8",
		timeout: childLimit,
	});
