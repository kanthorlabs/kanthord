import { readFileSync } from "node:fs";
import { codeFileList } from "./file-list.ts";

const suppressionList = [
	["biome", "ignore"].join("-"),
	...["ignore", "expect-error", "nocheck"].map((name) => `@ts-${name}`),
	["eslint", "disable"].join("-"),
];

const placeList = codeFileList.flatMap((file) =>
	readFileSync(file, "utf8")
		.split("\n")
		.flatMap((line, index) =>
			suppressionList.some((suppression) => line.includes(suppression))
				? [`${file}:${index + 1}`]
				: [],
		),
);

for (const place of placeList) {
	console.error(
		`${place}: suppressions: a suppression of a check. Repair the code instead.`,
	);
}
process.exitCode = placeList.length === 0 ? 0 : 1;
