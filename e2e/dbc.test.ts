import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";

interface Run {
	status: number | null;
	output: string;
}

const repository = resolve(import.meta.dirname, "..");
const skill = join(repository, ".agents", "skills", "dbc");
const script = join(skill, "script", "run.ts");
const example = join(skill, "example", "probe.ts");
const helperUrl = pathToFileURL(join(skill, "script", "probe.ts")).href;
const errorUrl = pathToFileURL(
	join(repository, "contracts", "src", "error.ts"),
).href;

const header = [
	`import { ProbeError, Refusal } from ${JSON.stringify(helperUrl)};`,
	`import { KanthordError } from ${JSON.stringify(errorUrl)};`,
	"const refuse = () => {",
	'\tthrow new KanthordError("error.probe.input.refused");',
	"};",
	"const fail = () => {",
	'\tthrow new ProbeError("the text is not in the file");',
	"};",
	"const refuseCommand = () => {",
	'\tthrow new Refusal(["error.probe.command.refused"]);',
	"};",
];

const clauseOf = (statement: string, ...probeList: string[]): string =>
	[
		"\t{",
		'\t\toperation: "operation",',
		'\t\tkind: "invariant",',
		`\t\tstatement: ${JSON.stringify(statement)},`,
		'\t\tbasis: "implied",',
		'\t\tsource: "A caller relies on it.",',
		`\t\tprobeList: [${probeList.join(", ")}],`,
		"\t},",
	].join("\n");

const refusedOf = (name: string, run: string): string =>
	`{ name: ${JSON.stringify(name)}, way: "form", expected: "refused", run: ${run} }`;

const returnedOf = (name: string, run: string): string =>
	`{ name: ${JSON.stringify(name)}, way: "control", expected: "returned", run: ${run} }`;

const mixedSource = [
	...header,
	"export const clauseList = [",
	clauseOf(
		"A clause that holds",
		returnedOf("an accepted input", "() => 42"),
		refusedOf("a refused input", "refuse"),
		refusedOf("a refused command", "refuseCommand"),
	),
	clauseOf(
		"A clause that an accepted input breaks",
		refusedOf("an input that must be refused", "() => 42"),
	),
	clauseOf(
		"A clause that a refused input breaks",
		returnedOf("an input that must be accepted", "refuse"),
	),
	clauseOf(
		"A clause that a crash breaks",
		refusedOf("an input that crashes", '() => JSON.parse("{")'),
	),
	clauseOf(
		"A clause that a judge breaks",
		'{ name: "two answers that differ", way: "rewrite", expected: "returned", run: () => [1, 2], judge: (value) => value[0] === value[1] }',
	),
	"\t{",
	'\t\toperation: "operation",',
	'\t\tkind: "precondition",',
	'\t\tstatement: "A stated clause with its quote",',
	'\t\tbasis: "stated",',
	'\t\tsource: "LICENSE",',
	'\t\tquote: "Apache License",',
	'\t\tprobeList: [{ name: "an accepted input", way: "control", expected: "returned", run: () => 1 }],',
	"\t},",
	"\t{",
	'\t\toperation: "operation",',
	'\t\tkind: "invariant",',
	'\t\tstatement: "A stated clause with a short quote of a long sentence",',
	'\t\tbasis: "stated",',
	'\t\tsource: ".agents/plans/kanthord/1-file-based-contract.md",',
	'\t\tquote: "at a time",',
	'\t\tprobeList: [{ name: "an accepted input", way: "control", expected: "returned", run: () => 1 }],',
	"\t},",
	"];",
	"",
].join("\n");

const invalidSource = [
	...header,
	"export const clauseList = [",
	clauseOf(
		"A clause with a probe that fails itself",
		refusedOf("a helper that does not find its text", "fail"),
		refusedOf("a mistake in the probe file", "() => undefined.x"),
	),
	"\t{",
	'\t\toperation: "operation",',
	'\t\tkind: "precondition",',
	'\t\tstatement: "A stated clause with a quote that no file holds",',
	'\t\tbasis: "stated",',
	'\t\tsource: "LICENSE",',
	'\t\tquote: "The licensor owes you a coffee",',
	'\t\tprobeList: [{ name: "an accepted input", way: "control", expected: "returned", run: () => 1 }],',
	"\t},",
	"];",
	"",
].join("\n");

const malformedSource = [
	"export const clauseList = [",
	'\t{ operation: "operation", kind: "wish", statement: "A clause", basis: "stated", source: "LICENSE", probeList: [] },',
	"];",
	"",
].join("\n");

const dbc = (argumentList: string[]): Promise<Run> =>
	new Promise((settle) => {
		execFile(
			"node",
			[script, ...argumentList],
			{ encoding: "utf8" },
			(error, stdout, stderr) => {
				const code = error === null ? 0 : error.code;
				settle({
					status: typeof code === "number" ? code : null,
					output: `${stdout}${stderr}`,
				});
			},
		);
	});

const dbcWith = async (source: string): Promise<Run> => {
	const directory = mkdtempSync(join(tmpdir(), "kanthord-dbc-test-"));
	try {
		writeFileSync(join(directory, "probe.ts"), source);
		return await dbc([join(directory, "probe.ts")]);
	} finally {
		rmSync(directory, { recursive: true, force: true });
	}
};

test("happy case: runs the example probe file, and every clause holds", async () => {
	const result = await dbc([example]);
	assert.equal(result.status, 0, result.output);
	assert.match(
		result.output,
		/^# DbC probe report\n\nProbes: 8\. Held: 8\. Broken: 0\. Invalid: 0\.\nClauses: 4\.\n/,
	);
	assert.match(result.output, /- held stated: 3\n- held implied: 1\n/);
	assert.match(result.output, /- broken stated: 0\n- broken implied: 0\n/);
	assert.match(
		result.output,
		/## 1\. held, stated invariant of readDirectory\n\nClause: At most one execution of a task runs at a time\./,
	);
	assert.match(
		result.output,
		/- held: \[order\] .*no `ended_at` in both executions\. Expected refused, observed refused: error\.directory\.execution\.multiple_running/,
	);
	assert.match(
		result.output,
		/## Ways and kinds\n[\s\S]*- order: readDirectory\n- moment: NO PROBE\n[\s\S]*- readDirectory: no precondition, no postcondition\n/,
	);
	assert.match(
		result.output,
		/- sentences of the sources that no clause quotes: [1-9]\d*\n/,
	);
	assert.match(
		result.output,
		/## Sentences of the sources that no clause quotes\n[\s\S]*- \.agents\/plans\/kanthord\/1-file-based-contract\.md:\d+: The order of the ids is the order of the attempts/,
	);
	assert.doesNotMatch(
		result.output,
		/- \.agents\/plans\/kanthord\/1-file-based-contract\.md:\d+: At most one execution of a task runs at a time/,
	);
});

test("edge case: reports a clause that an accepted input, a refused input, a crash or a judge breaks, and a sentence that only a short quote covers", async () => {
	const result = await dbcWith(mixedSource);
	assert.equal(result.status, 0, result.output);
	assert.match(
		result.output,
		/\nProbes: \d+\. Held: \d+\. Broken: 4\. Invalid: 0\.\n/,
	);
	assert.match(result.output, /- broken implied: 4\n/);
	assert.match(result.output, /- held stated: 2\n- held implied: 1\n/);
	assert.match(
		result.output,
		/- \.agents\/plans\/kanthord\/1-file-based-contract\.md:\d+: At most one execution of a task runs at a time/,
	);
	assert.match(
		result.output,
		/- held: \[form\] a refused input\. Expected refused, observed refused: error\.probe\.input\.refused/,
	);
	assert.match(
		result.output,
		/- held: \[form\] a refused command\. Expected refused, observed refused: error\.probe\.command\.refused/,
	);
	assert.match(
		result.output,
		/- broken: \[form\] an input that must be refused\. Expected refused, observed returned: 42/,
	);
	assert.match(
		result.output,
		/- broken: \[control\] an input that must be accepted\. Expected returned, observed refused: error\.probe\.input\.refused/,
	);
	assert.match(
		result.output,
		/- broken: \[form\] an input that crashes\. Expected refused, observed crashed: SyntaxError/,
	);
	assert.match(
		result.output,
		/- broken: \[rewrite\] two answers that differ\. Expected returned, observed returned: \[1,2\]/,
	);
	assert.ok(
		result.output.indexOf("## 1. broken") <
			result.output.indexOf("A clause that holds"),
		"the broken clauses come first",
	);
});

test("edge case: exits with 1 for a probe that fails itself, a quote that the source does not hold and a malformed clause, and with 2 for a usage error", async () => {
	const invalid = await dbcWith(invalidSource);
	assert.equal(invalid.status, 1, invalid.output);
	assert.match(
		invalid.output,
		/\nProbes: \d+\. Held: \d+\. Broken: 0\. Invalid: 2\.\n/,
	);
	assert.match(invalid.output, /- invalid stated: 1\n- invalid implied: 1\n/);
	assert.match(
		invalid.output,
		/- invalid: \[form\] a helper that does not find its text\. Expected refused, observed invalid: the text is not in the file/,
	);
	assert.match(
		invalid.output,
		/- invalid: \[form\] a mistake in the probe file\. Expected refused, observed invalid: the probe itself failed, TypeError/,
	);
	assert.match(
		invalid.output,
		/Fault: The source LICENSE does not hold the quote/,
	);

	const malformed = await dbcWith(malformedSource);
	assert.equal(malformed.status, 1, malformed.output);
	assert.match(malformed.output, /clauseList\.0\.kind is malformed/);
	assert.match(malformed.output, /clauseList\.0\.probeList is malformed/);

	const missing = await dbc([join(tmpdir(), "kanthord-no-probe.ts")]);
	assert.equal(missing.status, 1, missing.output);

	const usageList = await Promise.all([dbc([]), dbc(["--json"])]);
	for (const usage of usageList) {
		assert.equal(usage.status, 2, usage.output);
		assert.match(usage.output, /Usage:/);
	}
});
