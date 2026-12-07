import { execFileSync } from "node:child_process";
import { parseArgs } from "node:util";
import { z } from "zod";
import { isDigit, isEvery, isLower } from "./text.ts";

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
		isEvery(issue, isDigit) &&
		wordList.every(
			(word) =>
				word !== "" &&
				isEvery(word, (character) => isLower(character) || isDigit(character)),
		)
	);
};

const BranchName = z.string().refine(isBranchName);

const Argument = z.strictObject({ name: z.string().optional() });

const argument = Argument.parse(
	parseArgs({ options: { name: { type: "string" } } }).values,
);

const current = (): string =>
	execFileSync("git", ["branch", "--show-current"], {
		encoding: "utf8",
	}).trim();

const name = argument.name ?? current();
const exempt = argument.name === undefined && (name === "main" || name === "");

if (!exempt && !BranchName.safeParse(name).success) {
	console.error(
		`Branch name "${name}" does not follow "<type>/#<issueNumber>-<alias>". The type is one of feat, feature, fix, docs, style, refactor, test, chore. The alias uses lowercase letters, digits and hyphens.`,
	);
	process.exitCode = 1;
}
