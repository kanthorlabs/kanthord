import { readFile } from "node:fs/promises";
import { fileList } from "./process/file-list.ts";

// allow-regex: finds a personal home path at any place in a line, also right after an escaped line end or tab
const homePath = /(?:(?<![\w.~-])|(?<=\\[nrt]))\/(?:Users|home)\/[\w.-]+/;

const findPlaceList = async (file: string) => {
	const text = await readFile(file, "utf8");
	return text
		.split("\n")
		.flatMap((line, index) =>
			homePath.test(line) ? [`${file}:${index + 1}`] : [],
		);
};

const foundList = await Array.fromAsync(fileList, findPlaceList);
const placeList = foundList.flat();

for (const place of placeList) {
	console.error(
		`${place}: home-path: a personal home path. Write $HOME instead.`,
	);
}
process.exitCode = placeList.length === 0 ? 0 : 1;
