import { execFileSync } from "node:child_process";
import { lstatSync, readFileSync } from "node:fs";

const homePath = /(?<![\w.~-])\/(?:Users|home)\/[\w.-]+/;

const fileList = execFileSync(
	"git",
	["ls-files", "--cached", "--others", "--exclude-standard", "-z"],
	{ encoding: "utf8" },
)
	.split("\0")
	.filter((file) => lstatSync(file, { throwIfNoEntry: false })?.isFile());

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
