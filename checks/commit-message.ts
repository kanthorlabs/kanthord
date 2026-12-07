import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { z } from "zod";
import { hasLineTerminator, hasWhitespace } from "./text.ts";

const typeSet = new Set([
	"feat",
	"fix",
	"docs",
	"style",
	"refactor",
	"test",
	"chore",
]);

const isScope = (text: string): boolean =>
	text.length > 2 &&
	text.startsWith("(") &&
	text.endsWith(")") &&
	!hasWhitespace(text) &&
	!text.slice(1, -1).includes("(") &&
	!text.slice(1, -1).includes(")");

const isSubject = (text: string): boolean => {
	const separator = text.indexOf(": ");
	const head = text.slice(0, Math.max(separator, 0));
	const summary = text.slice(separator + 2);
	const open = head.indexOf("(");
	const type = open === -1 ? head : head.slice(0, open);
	return (
		separator !== -1 &&
		typeSet.has(type) &&
		(open === -1 || isScope(head.slice(open))) &&
		summary !== "" &&
		!hasWhitespace(summary.charAt(0)) &&
		!hasLineTerminator(summary)
	);
};

const Subject = z.string().refine(isSubject);

const Source = z.union([
	z.strictObject({ file: z.string().min(1) }),
	z.strictObject({ range: z.string().min(1) }),
]);

const source = Source.parse(
	parseArgs({
		options: { file: { type: "string" }, range: { type: "string" } },
	}).values,
);

const subjectList =
	"file" in source
		? [readFileSync(source.file, "utf8").split("\n", 1)[0] ?? ""]
		: execFileSync("git", ["log", "--no-merges", "--format=%s", source.range], {
				encoding: "utf8",
			})
				.split("\n")
				.filter((subject) => subject !== "");

const refused = subjectList.filter(
	(subject) => !Subject.safeParse(subject).success,
);

for (const subject of refused) {
	console.error(
		`Commit subject "${subject}" does not follow "<type>(<scope>): <subject>". The type is one of feat, fix, docs, style, refactor, test, chore. The scope is optional.`,
	);
}
process.exitCode = refused.length === 0 ? 0 : 1;
