import { readFileSync, realpathSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { z } from "zod";
import { errorListOf } from "../../../../contracts/src/error.ts";
import {
	Clause,
	Crash,
	kindList,
	type Probe,
	ProbeError,
	Refusal,
	wayList,
} from "./probe.ts";
import {
	isQuoted,
	type Sentence,
	sentenceListOf,
	squeeze,
} from "./sentence.ts";

type Result = "returned" | "refused" | "crashed" | "invalid";

type Verdict = "held" | "broken" | "invalid";

interface Observation {
	result: Result;
	value: unknown;
	detail: string;
}

interface ProbeReport {
	probe: Probe;
	observation: Observation;
	verdict: Verdict;
}

interface ClauseReport {
	clause: Clause;
	verdict: Verdict;
	fault: string | undefined;
	probeReportList: ProbeReport[];
}

const repository = resolve(import.meta.dirname, "..", "..", "..", "..");
const scriptUrl = pathToFileURL(import.meta.dirname).href;
const detailLimit = 240;
const markdownEnding = ".md";
const groupList = [
	"invalid stated",
	"invalid implied",
	"broken stated",
	"broken implied",
	"held stated",
	"held implied",
];
const usage = [
	"Usage:",
	"  node .agents/skills/dbc/script/run.ts <probe file>",
	"",
	"The probe file exports `clauseList`.",
].join("\n");

const Argument = z.tuple([
	z
		.string()
		.min(1)
		.refine((text) => !text.startsWith("-")),
]);

const jsonOf = (value: unknown): string => {
	try {
		return JSON.stringify(value) ?? String(value);
	} catch {
		return String(value);
	}
};

const show = (value: unknown): string => {
	const text = typeof value === "string" ? value : jsonOf(value);
	const line = text.split("\n").join("\\n");
	return line.length > detailLimit ? `${line.slice(0, detailLimit)}…` : line;
};

const messageOf = (error: unknown): string =>
	error instanceof Error
		? `${error.name}: ${error.message.split("\n")[0]}`
		: String(error);

const faultOf = (error: unknown): string =>
	error instanceof ProbeError ? error.message : messageOf(error);

const isProbeFault = (error: unknown, probeUrl: string): boolean => {
	if (!(error instanceof Error)) {
		return true;
	}
	const frame =
		(error.stack ?? "")
			.split("\n")
			.map((line) => line.trim())
			.find((line) => line.startsWith("at ") && !line.includes("node:")) ?? "";
	return frame.includes(probeUrl) || frame.includes(scriptUrl);
};

const codeListOf = (error: unknown): string[] | undefined => {
	try {
		return errorListOf(error).map((item) => item.code);
	} catch {
		return undefined;
	}
};

const refusalOf = (error: unknown): string[] | undefined => {
	if (error instanceof Refusal) {
		return error.codeList;
	}
	if (error instanceof z.ZodError) {
		return error.issues.map(
			(issue) => `schema ${issue.path.join(".")}: ${issue.message}`,
		);
	}
	return codeListOf(error);
};

const failureOf = (error: unknown, probeUrl: string): Observation => {
	const codeList = refusalOf(error);
	if (error instanceof ProbeError) {
		return { result: "invalid", value: undefined, detail: error.message };
	}
	if (codeList !== undefined) {
		return { result: "refused", value: codeList, detail: codeList.join(", ") };
	}
	if (error instanceof Crash || !isProbeFault(error, probeUrl)) {
		return { result: "crashed", value: undefined, detail: messageOf(error) };
	}
	return {
		result: "invalid",
		value: undefined,
		detail: `the probe itself failed, ${messageOf(error)}`,
	};
};

const observe = async (
	probe: Probe,
	probeUrl: string,
): Promise<Observation> => {
	try {
		const value = await probe.run();
		return { result: "returned", value, detail: show(value) };
	} catch (error) {
		return failureOf(error, probeUrl);
	}
};

const judge = (probe: Probe, observation: Observation): Verdict => {
	try {
		const isHeld = probe.judge === undefined || probe.judge(observation.value);
		return isHeld ? "held" : "broken";
	} catch {
		return "invalid";
	}
};

const verdictOf = (probe: Probe, observation: Observation): Verdict => {
	if (observation.result === "invalid") {
		return "invalid";
	}
	return observation.result === probe.expected
		? judge(probe, observation)
		: "broken";
};

const quoteFaultOf = (clause: Clause): string | undefined => {
	if (clause.basis !== "stated") {
		return undefined;
	}
	const file = join(repository, clause.source);
	if (statSync(file, { throwIfNoEntry: false })?.isFile() !== true) {
		return `The source ${clause.source} is not a file of the repository.`;
	}
	return squeeze(readFileSync(file, "utf8")).includes(
		squeeze(clause.quote ?? ""),
	)
		? undefined
		: `The source ${clause.source} does not hold the quote. Copy the words from the file.`;
};

const worstOf = (verdictList: Verdict[]): Verdict => {
	if (verdictList.includes("invalid")) {
		return "invalid";
	}
	return verdictList.includes("broken") ? "broken" : "held";
};

const reportOf = async (
	clause: Clause,
	probeUrl: string,
): Promise<ClauseReport> => {
	const fault = quoteFaultOf(clause);
	const probeReportList: ProbeReport[] = [];
	for (const probe of clause.probeList) {
		const observation = await observe(probe, probeUrl);
		probeReportList.push({
			probe,
			observation,
			verdict: verdictOf(probe, observation),
		});
	}
	const verdict = worstOf(probeReportList.map((item) => item.verdict));
	return {
		clause,
		verdict: fault === undefined ? verdict : "invalid",
		fault,
		probeReportList,
	};
};

const reportListOf = async (
	clauseList: Clause[],
	probeUrl: string,
): Promise<ClauseReport[]> => {
	const reportList: ClauseReport[] = [];
	for (const clause of clauseList) {
		reportList.push(await reportOf(clause, probeUrl));
	}
	return reportList;
};

const groupOf = (report: ClauseReport): string =>
	`${report.verdict} ${report.clause.basis}`;

const lineOf = (report: ProbeReport): string =>
	`- ${report.verdict}: [${report.probe.way}] ${report.probe.name}. Expected ${report.probe.expected}, observed ${report.observation.result}: ${report.observation.detail}`;

const textOf = (report: ClauseReport, position: number): string =>
	[
		`## ${position + 1}. ${report.verdict}, ${report.clause.basis} ${report.clause.kind} of ${report.clause.operation}`,
		"",
		`Clause: ${report.clause.statement}`,
		`Source: ${report.clause.source}`,
		...(report.fault === undefined ? [] : [`Fault: ${report.fault}`]),
		"",
		...report.probeReportList.map(lineOf),
		"",
	].join("\n");

const countOf = (reportList: ClauseReport[], group: string): number =>
	reportList.filter((report) => groupOf(report) === group).length;

const isMarkdownSource = (clause: Clause): boolean =>
	clause.basis === "stated" &&
	clause.source.endsWith(markdownEnding) &&
	statSync(join(repository, clause.source), {
		throwIfNoEntry: false,
	})?.isFile() === true;

const unquotedListOf = (clauseList: Clause[]): Sentence[] => {
	const statedList = clauseList.filter(isMarkdownSource);
	const quoteList = statedList.map((clause) => clause.quote ?? "");
	return [...new Set(statedList.map((clause) => clause.source))]
		.sort()
		.flatMap((source) => sentenceListOf(join(repository, source), source))
		.filter((sentence) => !isQuoted(sentence, quoteList));
};

const probeCountOf = (reportList: ClauseReport[], verdict: Verdict): number =>
	reportList
		.flatMap((report) => report.probeReportList)
		.filter((item) => item.verdict === verdict).length;

const probeLineOf = (reportList: ClauseReport[]): string => {
	const held = probeCountOf(reportList, "held");
	const broken = probeCountOf(reportList, "broken");
	const invalid = probeCountOf(reportList, "invalid");
	return `Probes: ${held + broken + invalid}. Held: ${held}. Broken: ${broken}. Invalid: ${invalid}.`;
};

const summaryOf = (
	reportList: ClauseReport[],
	unquotedList: Sentence[],
): string =>
	[
		"# DbC probe report",
		"",
		probeLineOf(reportList),
		`Clauses: ${reportList.length}.`,
		...groupList.map((group) => `- ${group}: ${countOf(reportList, group)}`),
		`- sentences of the sources that no clause quotes: ${unquotedList.length}`,
		"",
	].join("\n");

const unquotedTextOf = (unquotedList: Sentence[]): string =>
	[
		"## Sentences of the sources that no clause quotes",
		"",
		"Write a clause for each sentence that a run can decide and that no test covers yet. Leave the others.",
		"",
		...unquotedList.map(
			(sentence) => `- ${sentence.place}: ${show(sentence.text)}`,
		),
		"",
	].join("\n");

const operationListOf = (clauseList: Clause[]): string[] => [
	...new Set(clauseList.map((clause) => clause.operation)),
];

const wayLineOf = (way: string, clauseList: Clause[]): string => {
	const triedList = operationListOf(
		clauseList.filter((clause) =>
			clause.probeList.some((probe) => probe.way === way),
		),
	);
	return `- ${way}: ${triedList.length === 0 ? "NO PROBE" : triedList.join(", ")}`;
};

const kindLineOf = (operation: string, clauseList: Clause[]): string[] => {
	const missingList = kindList.filter(
		(kind) =>
			!clauseList.some(
				(clause) => clause.operation === operation && clause.kind === kind,
			),
	);
	return missingList.length === 0
		? []
		: [`- ${operation}: no ${missingList.join(", no ")}`];
};

const coverageTextOf = (clauseList: Clause[]): string =>
	[
		"## Ways and kinds",
		"",
		"Each way of the table in `SKILL.md`, and the operations that have a probe of it. Add a probe where a way fits an operation that is not in its line.",
		"",
		...wayList.map((way) => wayLineOf(way, clauseList)),
		"",
		"Each operation that has no clause of a kind. Add the clause, or leave it when the operation has nothing of that kind.",
		"",
		...operationListOf(clauseList).flatMap((operation) =>
			kindLineOf(operation, clauseList),
		),
		"",
	].join("\n");

const print = (reportList: ClauseReport[]): void => {
	const sortedList = groupList.flatMap((group) =>
		reportList.filter((report) => groupOf(report) === group),
	);
	const unquotedList = unquotedListOf(
		reportList.map((report) => report.clause),
	);
	console.log(summaryOf(reportList, unquotedList));
	console.log(sortedList.map(textOf).join("\n"));
	console.log(coverageTextOf(reportList.map((report) => report.clause)));
	console.log(unquotedTextOf(unquotedList));
};

const load = async (probeUrl: string): Promise<Clause[]> => {
	const module: Record<string, unknown> = await import(probeUrl);
	const parsed = z.array(Clause).min(1).safeParse(module.clauseList);
	if (!parsed.success) {
		throw new ProbeError(
			parsed.error.issues
				.map(
					(issue) =>
						`clauseList.${issue.path.join(".")} is malformed: ${issue.message}`,
				)
				.join("\n"),
		);
	}
	return parsed.data;
};

const run = async (file: string): Promise<number> => {
	try {
		const probeUrl = pathToFileURL(realpathSync(resolve(file))).href;
		const reportList = await reportListOf(await load(probeUrl), probeUrl);
		print(reportList);
		return reportList.some((report) => report.verdict === "invalid") ? 1 : 0;
	} catch (error) {
		console.error(`${file}: ${faultOf(error)}`);
		return 1;
	}
};

const main = async (): Promise<number> => {
	const argument = Argument.safeParse(process.argv.slice(2));
	if (!argument.success) {
		console.error(usage);
		return 2;
	}
	return run(argument.data[0]);
};

process.exitCode = await main();
