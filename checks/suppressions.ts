import { readFile } from "node:fs/promises";
import { basename } from "node:path";
import {
	codeFileList,
	fileList,
	hiddenList,
	linkList,
} from "./process/file-list.ts";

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

const findLineRefusalList = async (file: string) => {
	const text = await readFile(file, "utf8");
	return text
		.split("\n")
		.flatMap((line, index) =>
			suppressionList.some((suppression) => line.includes(suppression))
				? [
						`${file}:${index + 1}: suppressions: a suppression of a check. Repair the code instead.`,
					]
				: [],
		);
};

const foundList = await Array.fromAsync(codeFileList, findLineRefusalList);
const lineRefusalList = foundList.flat();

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
