import { readFileSync } from "node:fs";
import { basename, extname, sep } from "node:path";
import { z } from "zod";
import { fileListIn } from "./file-list.ts";

const listPath = "checks/e2e-first.json";
const e2eDirectory = "e2e/";
const testFileEnding = ".test.ts";
const runExtensionSet = new Set([".js", ".mjs", ".cjs", ".ts", ".mts", ".cts"]);

const Entry = z.strictObject({
	path: z.string().min(1),
	kind: z.enum(["integration", "unit"]),
	reason: z.string().trim().min(1),
});

const EntryList = z.array(Entry);

const isRunByTestRunner = (path: string): boolean => {
	const extension = extname(path);
	const stem = basename(path, extension);
	return (
		runExtensionSet.has(extension) &&
		(stem === "test" ||
			stem.startsWith("test-") ||
			stem.endsWith(".test") ||
			stem.endsWith("-test") ||
			stem.endsWith("_test") ||
			path.split("/").slice(0, -1).includes("test"))
	);
};

const messageListOf = (entryList: z.infer<typeof EntryList>): string[] => {
	const runList = fileListIn(".")
		.map((path) => path.split(sep).join("/"))
		.filter(isRunByTestRunner);
	const belowList = runList.filter(
		(path) => path.endsWith(testFileEnding) && !path.startsWith(e2eDirectory),
	);
	const listedSet = new Set(entryList.map((entry) => entry.path));
	return [
		...runList
			.filter((path) => !path.endsWith(testFileEnding))
			.map(
				(path) =>
					`${path}: the test runner runs this file. The name of a test file ends with "${testFileEnding}", and no other file has a name that the test runner picks.`,
			),
		...belowList
			.filter((path) => !listedSet.has(path))
			.map(
				(path) =>
					`${path}: a test file lives in "${e2eDirectory}". When no E2E test can cover the case, add the file to ${listPath} with its kind and the reason.`,
			),
		...entryList
			.filter((entry) => !belowList.includes(entry.path))
			.map(
				(entry) =>
					`${listPath}: "${entry.path}" is not a test file outside "${e2eDirectory}". Remove the entry.`,
			),
	];
};

const list = EntryList.safeParse(JSON.parse(readFileSync(listPath, "utf8")));

const messageList = list.success
	? messageListOf(list.data)
	: list.error.issues.map(
			(issue) =>
				`${listPath}: "${issue.path.join(".")}" is malformed. An entry holds a path, a kind ("integration" or "unit") and a reason.`,
		);

for (const message of messageList) {
	console.error(message);
}
process.exitCode = messageList.length === 0 ? 0 : 1;
