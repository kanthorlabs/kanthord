import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { z } from "zod";

const Subject = z
	.string()
	.regex(/^(feat|fix|docs|style|refactor|test|chore)(\([^()\s]+\))?: \S.*$/);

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
