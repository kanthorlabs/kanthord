import { execFileSync, spawnSync } from "node:child_process";
import {
	cpSync,
	mkdirSync,
	mkdtempDisposableSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { stripVTControlCharacters } from "node:util";
import { childLimit } from "./limit.ts";

const root = resolve(import.meta.dirname, "..", "..");

const copiedList = ["package.json", "tsconfig.json", "biome.json", "checks"];

const environment = Object.fromEntries(
	Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_")),
);

type StaticCheckParams = {
	trackedList?: string[];
	targetByLink?: Record<string, string>;
};

export const runStaticCheck = (
	textByFile: Record<string, string>,
	params: StaticCheckParams = {},
) => {
	using directory = mkdtempDisposableSync(join(tmpdir(), "repository-"));
	execFileSync("git", ["init", "--quiet"], {
		cwd: directory.path,
		env: environment,
		timeout: childLimit,
	});
	for (const path of copiedList) {
		cpSync(join(root, path), join(directory.path, path), { recursive: true });
	}
	writeFileSync(join(directory.path, "checks", "test-place.json"), "[]\n");
	symlinkSync(
		join(root, "node_modules"),
		join(directory.path, "node_modules"),
		"dir",
	);
	for (const [file, text] of Object.entries(textByFile)) {
		mkdirSync(join(directory.path, dirname(file)), { recursive: true });
		writeFileSync(join(directory.path, file), text);
	}
	for (const [link, target] of Object.entries(params.targetByLink ?? {})) {
		symlinkSync(target, join(directory.path, link));
	}
	if (params.trackedList) {
		execFileSync("git", ["add", "--force", "--", ...params.trackedList], {
			cwd: directory.path,
			env: environment,
			timeout: 30_000,
		});
	}
	const result = spawnSync("node", ["--run", "check:static"], {
		cwd: directory.path,
		env: environment,
		encoding: "utf8",
		timeout: childLimit,
	});
	return {
		status: result.status,
		output: stripVTControlCharacters(`${result.stdout}${result.stderr}`),
	};
};
