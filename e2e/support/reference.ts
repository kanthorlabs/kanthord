import { cp, mkdtempDisposable, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { z } from "zod";
import { runProgram } from "./process/run.ts";

export const root = resolve(import.meta.dirname, "..", "..");

export const referencePath = "docs/reference/command.md";

const checkPath = "checks/process/reference.ts";

const copiedList = ["package.json", "src", checkPath, referencePath];

const folderSchema = z.string().min(1);

const argumentListSchema = z.array(z.string());

export const runReferenceCheck = async (
	folder: string,
	argumentList: string[] = [],
) => {
	const checkedFolder = z.parse(folderSchema, folder);
	const checkedArgumentList = z.parse(argumentListSchema, argumentList);
	return runProgram("node", [checkPath, ...checkedArgumentList], {
		cwd: checkedFolder,
	});
};

export const copyReferenceProgram = async () => {
	const directory = await mkdtempDisposable(join(tmpdir(), "reference-"));
	for (const path of copiedList) {
		await cp(join(root, path), join(directory.path, path), { recursive: true });
	}
	await symlink(
		join(root, "node_modules"),
		join(directory.path, "node_modules"),
		"dir",
	);
	return directory;
};
