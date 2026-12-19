import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { parseArgs } from "node:util";
import { z } from "zod";
import {
	BASELINE_OPUS,
	BASELINE_SONNET,
	type Check,
	CheckWord,
	Gate,
	RECORD_ARM,
	SOURCE_ARM,
} from "./baseline-contract.ts";
import { requireVariant } from "./baseline-variant.ts";
import { ExitCode, refuseUsage, report } from "./command.ts";
import { SetKind } from "./contract.ts";
import { roundOf } from "./report-compare.ts";
import type { Report } from "./report-contract.ts";
import { gainOf, gainRangeOf } from "./report-draw.ts";
import { readReportFile } from "./report-file.ts";
import { sharedEntryListOf, sideOfReport } from "./report-side.ts";

const usage = "Usage: node evals/src/gate.ts <A> <B> <C> <D> [--file <file>]";
const defaultGateFile = resolve(
	import.meta.dirname,
	"..",
	"report",
	"gate.json",
);
const leftOutLimit = 0.02;
const anchorLow = 0.4;
const anchorHigh = 0.8;
const opusSource = { arm: SOURCE_ARM, model: BASELINE_OPUS };
const opusRecord = { arm: RECORD_ARM, model: BASELINE_OPUS };
const sonnetRecord = { arm: RECORD_ARM, model: BASELINE_SONNET };

const Option = z.object({
	file: z.tuple([
		z.string().min(1),
		z.string().min(1),
		z.string().min(1),
		z.string().min(1),
	]),
	option: z.strictObject({
		file: z.string().min(1).default(defaultGateFile),
	}),
});
type Option = z.infer<typeof Option>;

interface ReportPlace {
	path: string;
	report: Report;
}

interface SameParams {
	c: ReportPlace;
	d: ReportPlace;
}

const optionOf = (): Option | undefined => {
	try {
		const parsed = parseArgs({
			allowPositionals: true,
			options: { file: { type: "string" } },
			strict: true,
		});
		return Option.parse({ file: parsed.positionals, option: parsed.values });
	} catch {
		return undefined;
	}
};

const sameOf = (params: SameParams): Check => {
	if (params.c.report.run === params.d.report.run) {
		return { word: CheckWord.failed };
	}
	const pairList = sharedEntryListOf({
		first: sideOfReport(params.c.report, params.c.path),
		firstVariant: sonnetRecord,
		second: sideOfReport(params.d.report, params.d.path),
		secondVariant: sonnetRecord,
	}).map((entry) => ({ before: entry.first, after: entry.second }));
	if (pairList.length === 0) {
		return { word: CheckWord.failed };
	}
	const range = gainRangeOf(pairList);
	const low = roundOf(range.low ?? 0);
	const high = roundOf(range.high ?? 0);
	return {
		word: low <= 0 && high >= 0 ? CheckWord.passed : CheckWord.failed,
		value: roundOf(gainOf(pairList)),
		low,
		high,
	};
};

const leftOutOf = (reportList: Report[]): Check => {
	const countList = reportList.flatMap((item) =>
		item.variant.map((variant) => variant.count),
	);
	const leftOut = countList.reduce((sum, count) => sum + count.left_out, 0);
	const total = countList.reduce(
		(sum, count) =>
			sum + count.passed + count.failed + count.unpublished + count.left_out,
		0,
	);
	if (total === 0) {
		return { word: CheckWord.failed };
	}
	const share = leftOut / total;
	return {
		word: share < leftOutLimit ? CheckWord.passed : CheckWord.failed,
		value: roundOf(share),
	};
};

const anchorOf = (b: Report): Check => {
	const rate = requireVariant(b, opusRecord).pass_rate ?? 0;
	const isInside = rate >= anchorLow && rate <= anchorHigh;
	const wordList =
		b.set.kind === SetKind.deepswe
			? [CheckWord.inside, CheckWord.outside]
			: [CheckWord.passed, CheckWord.failed];
	return {
		word: (isInside ? wordList[0] : wordList[1]) ?? CheckWord.failed,
		value: roundOf(rate),
	};
};

const gateOf = async (option: Option): Promise<Gate> => {
	const placeList: ReportPlace[] = [];
	for (const file of option.file) {
		const path = resolve(file);
		placeList.push({ path, report: await readReportFile(path) });
	}
	const [a, b, c, d] = placeList as [
		ReportPlace,
		ReportPlace,
		ReportPlace,
		ReportPlace,
	];
	requireVariant(a.report, opusSource);
	requireVariant(b.report, opusRecord);
	requireVariant(c.report, sonnetRecord);
	requireVariant(d.report, sonnetRecord);
	const same = sameOf({ c, d });
	const leftOut = leftOutOf(placeList.map((place) => place.report));
	const anchor = anchorOf(b.report);
	return Gate.parse({
		version: 1,
		run: [a, b, c, d].map((place) => place.report.run),
		same,
		left_out: leftOut,
		anchor,
		passed:
			same.word === CheckWord.passed &&
			leftOut.word === CheckWord.passed &&
			anchor.word !== CheckWord.failed,
	});
};

const runGate = async (option: Option): Promise<number> => {
	const gate = await gateOf(option);
	const path = resolve(option.option.file);
	await mkdir(dirname(path), { recursive: true });
	await writeFile(path, `${JSON.stringify(gate, null, "\t")}\n`);
	for (const check of ["same", "left_out", "anchor"] as const) {
		process.stdout.write(`${JSON.stringify({ check, ...gate[check] })}\n`);
	}
	return gate.passed ? ExitCode.done : ExitCode.error;
};

const main = async (): Promise<number> => {
	const option = optionOf();
	if (option === undefined) {
		return refuseUsage(usage);
	}
	try {
		return await runGate(option);
	} catch (error) {
		return report(error);
	}
};

process.exitCode = await main();
