import { execFileSync } from "node:child_process";
import { parseArgs } from "node:util";
import { z } from "zod";
import { BranchName, branchRule } from "./branch.ts";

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
	console.error(`Branch name "${name}" ${branchRule}`);
	process.exitCode = 1;
}
