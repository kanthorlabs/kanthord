import { readFileSync } from "node:fs";
import { fileList } from "./process/file-list.ts";

// allow-regex: finds a personal home path at any place in a line, also right after an escaped line end or tab
const homePath = /(?:(?<![\w.~-])|(?<=\\[nrt]))\/(?:Users|home)\/[\w.-]+/;

const placeList = fileList.flatMap((file) =>
	readFileSync(file, "utf8")
		.split("\n")
		.flatMap((line, index) =>
			homePath.test(line) ? [`${file}:${index + 1}`] : [],
		),
);

for (const place of placeList) {
	console.error(
		`${place}: home-path: a personal home path. Write $HOME instead.`,
	);
}
process.exitCode = placeList.length === 0 ? 0 : 1;
