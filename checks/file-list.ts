import { readdirSync } from "node:fs";
import { join } from "node:path";

const skippedDirectorySet = new Set(["node_modules", ".git", ".dev"]);

export const fileListIn = (directory: string): string[] =>
	readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
		const path = join(directory, entry.name);
		if (entry.isDirectory()) {
			return skippedDirectorySet.has(entry.name) ? [] : fileListIn(path);
		}
		return entry.isFile() ? [path] : [];
	});
