import { execFileSync } from "node:child_process";
import { parseArgs } from "node:util";
import { z } from "zod";

const BranchName = z
	.string()
	.regex(
		/^(feat|feature|fix|docs|style|refactor|test|chore)\/#[0-9]+-[a-z0-9]+(-[a-z0-9]+)*$/,
	);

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
