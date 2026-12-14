import { z } from "zod";
import { digit, isEvery, lowerLetter } from "./text.ts";

const typeSet = new Set([
	"feat",
	"feature",
	"fix",
	"docs",
	"style",
	"refactor",
	"test",
	"chore",
]);

const isBranchName = (name: string): boolean => {
	const slash = name.indexOf("/");
	const rest = name.slice(slash + 1);
	const dash = rest.indexOf("-");
	const issue = rest.slice(1, Math.max(dash, 1));
	const wordList = rest.slice(dash + 1).split("-");
	return (
		slash !== -1 &&
		typeSet.has(name.slice(0, slash)) &&
		rest.startsWith("#") &&
		dash !== -1 &&
		issue !== "" &&
		isEvery(issue, digit) &&
		wordList.every(
			(word) => word !== "" && isEvery(word, `${lowerLetter}${digit}`),
		)
	);
};

export const BranchName = z.string().refine(isBranchName);

export const branchRule =
	'does not follow "<type>/#<issueNumber>-<alias>". The type is one of feat, feature, fix, docs, style, refactor, test, chore. The alias uses lowercase letters, digits and hyphens.';

export const directoryNameOf = (name: string): string =>
	name.slice(name.indexOf("/#") + 2);
