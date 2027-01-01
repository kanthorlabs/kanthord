import { readFile } from "node:fs/promises";
import { codeFileList } from "./process/file-list.ts";

const skippedFolder = ".agents/skills/kanthord/scripts/";

const countLine = (text: string) => {
	const partList = text.split("\n");
	return partList.at(-1) === "" ? partList.length - 1 : partList.length;
};

const findRefusalList = async (file: string) => {
	const limit = file.endsWith(".test.ts") ? 1000 : 500;
	const count = countLine(await readFile(file, "utf8"));
	return count > limit
		? [
				`${file}:${limit + 1}: file-size: ${count} lines, and the limit is ${limit}. Split the file.`,
			]
		: [];
};

const judgedList = codeFileList.filter(
	(file) => !file.startsWith(skippedFolder),
);
const foundList = await Array.fromAsync(judgedList, findRefusalList);
const refusalList = foundList.flat();

for (const refusal of refusalList) {
	console.error(refusal);
}
process.exitCode = refusalList.length === 0 ? 0 : 1;
