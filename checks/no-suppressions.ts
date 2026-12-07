import { readFileSync } from "node:fs";
import { extname } from "node:path";
import { fileListIn } from "./file-list.ts";

const marker = ["biome", "ignore"].join("-");
const checkedExtensionSet = new Set([
	".ts",
	".mts",
	".cts",
	".tsx",
	".js",
	".mjs",
	".cjs",
	".jsx",
	".json",
	".jsonc",
	".css",
]);

const offenderList = fileListIn(".").filter(
	(path) =>
		checkedExtensionSet.has(extname(path)) &&
		readFileSync(path, "utf8").includes(marker),
);

for (const path of offenderList) {
	console.error(`${path}: a suppression comment is forbidden.`);
}
process.exitCode = offenderList.length === 0 ? 0 : 1;
