import { readFile, stat } from "node:fs/promises";
import { basename } from "node:path";
import { z } from "zod";
import { fileList } from "./process/file-list.ts";

const listFile = "checks/test-place.json";

const skippedFolder = ".agents/skills/kanthord/scripts/";

const runFolderList = ["e2e/", "src/", "checks/"];

const entryListSchema = z.array(
	z.strictObject({ path: z.string(), reason: z.string() }),
);

type Entry = z.infer<typeof entryListSchema>[number];

const readEntryList = async () => {
	try {
		const value = JSON.parse(await readFile(listFile, "utf8"));
		return entryListSchema.safeParse(value).data;
	} catch {
		return undefined;
	}
};

const findEntryReason = async ({ path, reason }: Entry) => {
	const found = await stat(path, { throwIfNoEntry: false });
	if (!found?.isFile()) {
		return `the file ${path} does not exist. Remove its entry.`;
	}
	const isRun =
		path.endsWith(".test.ts") &&
		runFolderList.some((folder) => path.startsWith(folder));
	if (!isRun) {
		return `${path} never runs. List a *.test.ts file of ${runFolderList.join(" or ")}.`;
	}
	return reason.trim() === ""
		? `the entry of ${path} has no reason.`
		: undefined;
};

const findFileReason = (file: string, listedSet: Set<string>) => {
	const name = basename(file);
	const isOther = name.includes(".test.") && !name.endsWith(".test.ts");
	if (name.includes(".spec.") || isOther) {
		return "check never runs this file. Name a test *.test.ts.";
	}
	const isOutside = name.endsWith(".test.ts") && !file.startsWith("e2e/");
	return isOutside && !listedSet.has(file)
		? `a test belongs in e2e/. Move it, or list it with its reason in ${listFile}.`
		: undefined;
};

const findEntryRefusalList = async (entry: Entry) => {
	const reason = await findEntryReason(entry);
	return reason === undefined ? [] : [`${listFile}: test-place: ${reason}`];
};

const entryList = await readEntryList();
const listedSet = new Set(entryList?.map((entry) => entry.path));

const formRefusalList =
	entryList === undefined
		? [
				`${listFile}: test-place: write a list of objects with a path and a reason.`,
			]
		: [];

const foundList = await Array.fromAsync(entryList ?? [], findEntryRefusalList);
const entryRefusalList = foundList.flat();

const fileRefusalList = fileList
	.filter((file) => !file.startsWith(skippedFolder))
	.flatMap((file) => {
		const reason = findFileReason(file, listedSet);
		return reason === undefined ? [] : [`${file}: test-place: ${reason}`];
	});

const refusalList = [
	...formRefusalList,
	...entryRefusalList,
	...fileRefusalList,
];

for (const refusal of refusalList) {
	console.error(refusal);
}
process.exitCode = refusalList.length === 0 ? 0 : 1;
