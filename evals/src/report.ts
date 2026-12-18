import { readFile, stat, writeFile } from "node:fs/promises";
import { basename, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { z } from "zod";
import { ExitCode, refuseUsage, report } from "./command.ts";
import { EvaluationError, EvaluationErrorCode } from "./contract.ts";
import { readEvaluation } from "./evaluation-file.ts";
import { buildReport } from "./report-build.ts";
import type { AnchorParams } from "./report-compare.ts";
import {
	Report,
	ReportError,
	ReportErrorCode,
	RunName,
} from "./report-contract.ts";
import { readRun } from "./report-read.ts";
import {
	hasVariant,
	type Side,
	sideOfReport,
	sideOfRun,
} from "./report-side.ts";
import { printReport } from "./report-text.ts";

const usage =
	"Usage: node evals/src/report.ts <run> [--against <run or report file>] [--anchor-arm <name> --anchor-model <model> [--anchor-run <run or report file>]]";
const evaluationFile = "evaluation.json";
const reportFile = "report.json";

const Option = z
	.object({
		run: z.tuple([z.string().min(1)]),
		option: z.strictObject({
			against: z.string().min(1).optional(),
			"anchor-arm": z.string().min(1).optional(),
			"anchor-model": z.string().min(1).optional(),
			"anchor-run": z.string().min(1).optional(),
		}),
	})
	.refine(
		(value) =>
			(value.option["anchor-arm"] === undefined) ===
			(value.option["anchor-model"] === undefined),
	)
	.refine(
		(value) =>
			value.option["anchor-run"] === undefined ||
			value.option["anchor-arm"] !== undefined,
	);
type Option = z.infer<typeof Option>;

interface RunSide {
	side: Side;
	directory: string;
}

const optionOf = (): Option | undefined => {
	try {
		const parsed = parseArgs({
			allowPositionals: true,
			options: {
				against: { type: "string" },
				"anchor-arm": { type: "string" },
				"anchor-model": { type: "string" },
				"anchor-run": { type: "string" },
			},
			strict: true,
		});
		return Option.parse({ run: parsed.positionals, option: parsed.values });
	} catch {
		return undefined;
	}
};

const kindOf = async (path: string): Promise<"directory" | "file" | "none"> => {
	try {
		return (await stat(path)).isDirectory() ? "directory" : "file";
	} catch {
		return "none";
	}
};

const unknownRun = (path: string): EvaluationError =>
	new EvaluationError(EvaluationErrorCode.runUnknown, { detail: { path } });

const runSideOf = async (directory: string) => {
	const path = join(directory, evaluationFile);
	if ((await kindOf(path)) !== "file") {
		throw unknownRun(directory);
	}
	const evaluation = await readEvaluation(path);
	const run = RunName.parse(basename(directory));
	const scenarioList = await readRun(directory, evaluation);
	return { run, evaluation, scenarioList };
};

const jsonOf = (text: string): unknown => {
	try {
		return JSON.parse(text);
	} catch {
		return undefined;
	}
};

const reportSideOf = async (path: string): Promise<Side> => {
	const parsed = Report.safeParse(
		jsonOf(await readFile(path, "utf8").catch(() => "")),
	);
	if (!parsed.success) {
		throw new ReportError(ReportErrorCode.fileInvalid, { detail: { path } });
	}
	return sideOfReport(parsed.data, path);
};

const sideAt = async (text: string): Promise<RunSide> => {
	const path = resolve(text);
	const kind = await kindOf(path);
	if (kind === "none") {
		throw unknownRun(path);
	}
	return {
		directory: path,
		side:
			kind === "file"
				? await reportSideOf(path)
				: sideOfRun(await runSideOf(path)),
	};
};

const anchorOf = async (
	option: Option,
	side: Side,
): Promise<AnchorParams | undefined> => {
	const arm = option.option["anchor-arm"];
	const model = option.option["anchor-model"];
	if (arm === undefined || model === undefined) {
		return undefined;
	}
	const anchorRun = option.option["anchor-run"];
	const anchorSide =
		anchorRun === undefined ? side : (await sideAt(anchorRun)).side;
	const variant = { arm, model };
	if (!hasVariant(anchorSide, variant)) {
		throw new ReportError(ReportErrorCode.anchorUnknown, {
			detail: { arm, model },
		});
	}
	return { side: anchorSide, variant };
};

const reportRun = async (option: Option): Promise<number> => {
	const directory = resolve(option.run[0]);
	const run = await runSideOf(directory);
	const side = sideOfRun(run);
	const against =
		option.option.against === undefined
			? undefined
			: (await sideAt(option.option.against)).side;
	const value = buildReport({
		...run,
		against,
		anchor: await anchorOf(option, side),
	});
	await writeFile(
		join(directory, reportFile),
		`${JSON.stringify(value, null, "\t")}\n`,
	);
	printReport(value);
	return ExitCode.done;
};

const main = async (): Promise<number> => {
	const option = optionOf();
	if (option === undefined) {
		return refuseUsage(usage);
	}
	try {
		return await reportRun(option);
	} catch (error) {
		return report(error);
	}
};

process.exitCode = await main();
