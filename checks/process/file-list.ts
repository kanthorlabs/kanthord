import { execFile } from "node:child_process";
import { lstat } from "node:fs/promises";
import { promisify } from "node:util";

const codeSuffixList = [".ts", ".mts", ".cts", ".js", ".mjs", ".cjs"];

const startProgram = promisify(execFile);

const readPathList = async (argumentList: string[]) => {
	const { stdout, stderr } = await startProgram("git", argumentList);
	process.stderr.write(stderr);
	return stdout.split("\0");
};

const readEntry = (path: string) =>
	lstat(path).catch((error: NodeJS.ErrnoException) => {
		if (error.code === "ENOENT") return undefined;
		throw error;
	});

const pathList = await readPathList([
	"ls-files",
	"--cached",
	"--others",
	"--exclude-standard",
	"-z",
]);

const entryList = await Array.fromAsync(pathList, async (path) => ({
	path,
	entry: await readEntry(path),
}));

export const fileList = entryList
	.filter(({ entry }) => entry?.isFile())
	.map(({ path }) => path);

export const linkList = entryList
	.filter(({ entry }) => entry?.isSymbolicLink())
	.map(({ path }) => path);

export const codeFileList = fileList.filter((file) =>
	codeSuffixList.some((suffix) => file.endsWith(suffix)),
);

const ignoredList = await readPathList([
	"ls-files",
	"-ci",
	"--exclude-per-directory=.gitignore",
	"-z",
]);

export const hiddenList = ignoredList.filter((file) => file !== "");
