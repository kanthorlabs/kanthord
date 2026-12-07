import { readdirSync, readFileSync } from "node:fs";
import { extname, join } from "node:path";

const marker = ["biome", "ignore"].join("-");
const skippedDirectorySet = new Set(["node_modules", ".git", ".dev"]);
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

const fileListIn = (directory: string): string[] =>
	readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
		const path = join(directory, entry.name);
		if (entry.isDirectory()) {
			return skippedDirectorySet.has(entry.name) ? [] : fileListIn(path);
		}
		return entry.isFile() && checkedExtensionSet.has(extname(entry.name))
			? [path]
			: [];
	});

const offenderList = fileListIn(".").filter((path) =>
	readFileSync(path, "utf8").includes(marker),
);

for (const path of offenderList) {
	console.error(`${path}: a suppression comment is forbidden.`);
}
process.exitCode = offenderList.length === 0 ? 0 : 1;
