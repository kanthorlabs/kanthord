import assert from "node:assert/strict";
import {
	cp,
	mkdir,
	mkdtempDisposable,
	readdir,
	symlink,
	writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { stripVTControlCharacters } from "node:util";
import { z } from "zod";
import { runProgram } from "./process/run.ts";
import { textByNameSchema, textListSchema, textSchema } from "./schema.ts";

const root = resolve(import.meta.dirname, "..", "..");

const copiedList = ["package.json", "tsconfig.json", "biome.json", "checks"];

const environment = Object.fromEntries(
	Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_")),
);

type StaticCheckParams = {
	trackedList?: string[];
	targetByLink?: Record<string, string>;
	parent?: string;
};

const staticCheckParamsSchema = z.strictObject({
	trackedList: textListSchema.optional(),
	targetByLink: textByNameSchema.optional(),
	parent: textSchema.optional(),
});

const runSetup = async (cwd: string, argumentList: string[]) => {
	const result = await runProgram("git", argumentList, { cwd, environment });
	assert.equal(result.status, 0, result.stderr);
};

const excludeCopied = async (repository: string, givenList: string[]) => {
	const entryList = await readdir(join(repository, "checks"), {
		recursive: true,
		withFileTypes: true,
	});
	const givenSet = new Set(givenList);
	const lineList = entryList
		.filter((entry) => entry.isFile())
		.map((entry) => relative(repository, join(entry.parentPath, entry.name)))
		.filter((path) => !givenSet.has(path))
		.map((path) => `/${path}\n`);
	const folder = join(repository, ".git", "info");
	await mkdir(folder, { recursive: true });
	await writeFile(join(folder, "exclude"), lineList.join(""));
};

export const runStaticCheck = async (
	textByFile: Record<string, string>,
	params: StaticCheckParams = {},
) => {
	const checkedTextByFile = z.parse(textByNameSchema, textByFile);
	const checkedParams = z.parse(staticCheckParamsSchema, params);
	await using directory = await mkdtempDisposable(
		join(tmpdir(), "repository-"),
	);
	const repository = join(directory.path, checkedParams.parent ?? "");
	await mkdir(repository, { recursive: true });
	await runSetup(repository, ["init", "--quiet"]);
	for (const path of copiedList) {
		await cp(join(root, path), join(repository, path), { recursive: true });
	}
	await writeFile(join(repository, "checks", "test-place.json"), "[]\n");
	await symlink(
		join(root, "node_modules"),
		join(repository, "node_modules"),
		"dir",
	);
	await excludeCopied(repository, [
		...Object.keys(checkedTextByFile),
		...Object.keys(checkedParams.targetByLink ?? {}),
		...(checkedParams.trackedList ?? []),
	]);
	for (const [file, text] of Object.entries(checkedTextByFile)) {
		await mkdir(join(repository, dirname(file)), { recursive: true });
		await writeFile(join(repository, file), text);
	}
	for (const [link, target] of Object.entries(
		checkedParams.targetByLink ?? {},
	)) {
		await symlink(target, join(repository, link));
	}
	const { trackedList } = checkedParams;
	if (trackedList) {
		await runSetup(repository, ["add", "--force", "--", ...trackedList]);
	}
	const result = await runProgram("node", ["--run", "check:static"], {
		cwd: repository,
		environment,
	});
	return {
		status: result.status,
		output: stripVTControlCharacters(`${result.stdout}${result.stderr}`),
	};
};
