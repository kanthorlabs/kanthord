import { readdirSync, readFileSync } from "node:fs";
import { extname, join } from "node:path";

const marker = ["biome", "ignore"].join("-");
const skippedDirectories = new Set(["node_modules", ".git", ".dev"]);
const checkedExtensions = new Set([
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

const filesIn = (directory: string): string[] =>
	readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
		const path = join(directory, entry.name);
		if (entry.isDirectory()) {
			return skippedDirectories.has(entry.name) ? [] : filesIn(path);
		}
		return entry.isFile() && checkedExtensions.has(extname(entry.name))
			? [path]
			: [];
	});

const offenders = filesIn(".").filter((path) =>
	readFileSync(path, "utf8").includes(marker),
);

for (const path of offenders) {
	console.error(`${path}: a suppression comment is forbidden.`);
}
process.exitCode = offenders.length === 0 ? 0 : 1;
