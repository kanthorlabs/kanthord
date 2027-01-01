import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { codeFileList, fileList, linkList } from "./file-list.ts";

const suppressionList = [
	["biome", "ignore"].join("-"),
	...["ignore", "expect-error", "nocheck"].map((name) => `@ts-${name}`),
	["eslint", "disable"].join("-"),
];

const rootConfig = "biome.json";
const configNameList = [
	"biome.json",
	"biome.jsonc",
	".biome.json",
	".biome.jsonc",
];

const hiddenList = execFileSync(
	"git",
	["ls-files", "-ci", "--exclude-per-directory=.gitignore", "-z"],
	{ encoding: "utf8" },
)
	.split("\0")
	.filter((file) => file !== "");

const lineRefusalList = codeFileList.flatMap((file) =>
	readFileSync(file, "utf8")
		.split("\n")
		.flatMap((line, index) =>
			suppressionList.some((suppression) => line.includes(suppression))
				? [
						`${file}:${index + 1}: suppressions: a suppression of a check. Repair the code instead.`,
					]
				: [],
		),
);

const configRefusalList = fileList
	.filter(
		(file) => file !== rootConfig && configNameList.includes(basename(file)),
	)
	.map(
		(file) =>
			`${file}: suppressions: a second config of Biome. Only ${rootConfig} at the root configures it.`,
	);

const ignoreRefusalList = [...fileList, ...linkList]
	.filter((file) => basename(file) === ".ignore")
	.map(
		(file) =>
			`${file}: suppressions: Biome hides the files that it names. Use .gitignore instead.`,
	);

const gitignoreRefusalList = linkList
	.filter((link) => basename(link) === ".gitignore")
	.map(
		(link) =>
			`${link}: suppressions: a link that Biome follows and git does not. Use a file instead.`,
	);

const hiddenRefusalList = hiddenList.map(
	(file) =>
		`${file}: suppressions: git tracks this file and a .gitignore names it, so no rule reads it. Change the .gitignore, or remove the file from git.`,
);

const refusalList = [
	...lineRefusalList,
	...configRefusalList,
	...ignoreRefusalList,
	...gitignoreRefusalList,
	...hiddenRefusalList,
];

for (const refusal of refusalList) {
	console.error(refusal);
}
process.exitCode = refusalList.length === 0 ? 0 : 1;
