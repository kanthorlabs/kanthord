import { execFileSync } from "node:child_process";
import { lstatSync } from "node:fs";

const codeSuffixList = [".ts", ".mts", ".cts", ".js", ".mjs", ".cjs"];

export const fileList = execFileSync(
	"git",
	["ls-files", "--cached", "--others", "--exclude-standard", "-z"],
	{ encoding: "utf8" },
)
	.split("\0")
	.filter((file) => lstatSync(file, { throwIfNoEntry: false })?.isFile());

export const codeFileList = fileList.filter((file) =>
	codeSuffixList.some((suffix) => file.endsWith(suffix)),
);
