import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { z } from "zod";
import {
	CalibrationError,
	CalibrationErrorCode,
	CalibrationWord,
	nearestModelByModel,
	Published,
	type PublishedModel,
} from "./baseline-contract.ts";
import { requireVariant } from "./baseline-variant.ts";
import { ExitCode, refuseUsage, report } from "./command.ts";
import { deepswePublishedFile } from "./deepswe.ts";
import { roundOf } from "./report-compare.ts";
import { readReportFile } from "./report-file.ts";
import { variantKeyOf } from "./report-read.ts";
import { sideOfReport } from "./report-side.ts";

const usage =
	"Usage: node evals/src/calibrate.ts <report file> --arm <name> --model <model> [--published-file <file>]";

const nearestOf = (model: string): PublishedModel | undefined => {
	const name = model.split(":")[0] ?? "";
	return Object.hasOwn(nearestModelByModel, name)
		? nearestModelByModel[name]
		: undefined;
};

const Option = z.object({
	report: z.tuple([z.string().min(1)]),
	option: z.strictObject({
		arm: z.string().min(1),
		model: z.string().refine((model) => nearestOf(model) !== undefined),
		"published-file": z.string().min(1).default(deepswePublishedFile),
	}),
});
type Option = z.infer<typeof Option>;

interface PublishedSum {
	trial: number;
	passed: number;
}

interface SumParams {
	published: Published;
	model: PublishedModel;
}

const optionOf = (): Option | undefined => {
	try {
		const parsed = parseArgs({
			allowPositionals: true,
			options: {
				arm: { type: "string" },
				model: { type: "string" },
				"published-file": { type: "string" },
			},
			strict: true,
		});
		return Option.parse({ report: parsed.positionals, option: parsed.values });
	} catch {
		return undefined;
	}
};

const sumOf = (nameList: string[], params: SumParams): PublishedSum => {
	const sum: PublishedSum = { trial: 0, passed: 0 };
	for (const name of nameList) {
		const trial = Object.hasOwn(params.published.scenario, name)
			? params.published.scenario[name]?.[params.model]
			: undefined;
		if (trial === undefined || trial.trial === 0) {
			throw new CalibrationError(CalibrationErrorCode.publishedMissing, {
				detail: { scenario: name },
			});
		}
		sum.trial += trial.trial;
		sum.passed += trial.passed;
	}
	return sum;
};

const calibrate = async (option: Option): Promise<number> => {
	const path = resolve(option.report[0]);
	const reportFile = await readReportFile(path);
	const side = sideOfReport(reportFile, path);
	const variant = { arm: option.option.arm, model: option.option.model };
	const high = requireVariant(reportFile, variant).pass_rate_high;
	const model = nearestOf(variant.model) as PublishedModel;
	const published = Published.parse(
		JSON.parse(await readFile(option.option["published-file"], "utf8")),
	);
	const nameList = [
		...(side.entryByVariant.get(variantKeyOf(variant))?.values() ?? []),
	]
		.map((entry) => entry.name)
		.sort();
	const sum = sumOf(nameList, { published, model });
	const rate = sum.passed / sum.trial;
	const word =
		(high ?? 0) < rate ? CalibrationWord.low : CalibrationWord.notLow;
	process.stdout.write(
		`${JSON.stringify({
			word,
			model,
			scenario: nameList.length,
			pass_rate_high: high,
			published: roundOf(rate),
			trial: sum.trial,
			passed: sum.passed,
		})}\n`,
	);
	return word === CalibrationWord.low ? ExitCode.error : ExitCode.done;
};

const main = async (): Promise<number> => {
	const option = optionOf();
	if (option === undefined) {
		return refuseUsage(usage);
	}
	try {
		return await calibrate(option);
	} catch (error) {
		return report(error);
	}
};

process.exitCode = await main();
