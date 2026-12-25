import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..", "..");

export const manifest = JSON.parse(
	readFileSync(join(root, "package.json"), "utf8"),
);

export const runCommand = (argumentList: string[]) =>
	spawnSync(join(root, manifest.bin.kanthord), argumentList, {
		encoding: "utf8",
	});
