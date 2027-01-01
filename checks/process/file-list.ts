import { execFileSync } from "node:child_process";
import { lstatSync } from "node:fs";

const codeSuffixList = [".ts", ".mts", ".cts", ".js", ".mjs", ".cjs"];

const pathList = execFileSync(
	"git",
	["ls-files", "--cached", "--others", "--exclude-standard", "-z"],
	{ encoding: "utf8" },
).split("\0");

const readEntry = (path: string) => lstatSync(path, { throwIfNoEntry: false });

export const fileList = pathList.filter((path) => readEntry(path)?.isFile());

export const linkList = pathList.filter((path) =>
	readEntry(path)?.isSymbolicLink(),
);

export const codeFileList = fileList.filter((file) =>
	codeSuffixList.some((suffix) => file.endsWith(suffix)),
);

export const hiddenList = execFileSync(
	"git",
	["ls-files", "-ci", "--exclude-per-directory=.gitignore", "-z"],
	{ encoding: "utf8" },
)
	.split("\0")
	.filter((file) => file !== "");
