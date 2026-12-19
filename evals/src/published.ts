import { writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { Commit } from "@kanthord/contracts/src/v1/agent.ts";
import { z } from "zod";
import {
	CalibrationError,
	CalibrationErrorCode,
	PUBLISHED_LEVEL,
	PUBLISHED_RELEASE,
	Published,
	PublishedModel,
	type PublishedTrial,
} from "./baseline-contract.ts";
import { ExitCode, refuseUsage, report } from "./command.ts";
import { DeepsweError, DeepsweErrorCode } from "./contract.ts";
import {
	DEEPSWE_COMMIT,
	deepsweImageFile,
	deepswePublishedFile,
	readImageFile,
} from "./deepswe.ts";

const deepsweSite = "https://deepswe.datacurve.ai";

const usage =
	"Usage: node evals/src/published.ts [--commit <commit>] [--image-file <file>] [--site <address>] [--file <file>]";
const trialPath = `/artifacts/${PUBLISHED_RELEASE}/trials.json`;

const Option = z.strictObject({
	commit: Commit.default(DEEPSWE_COMMIT),
	"image-file": z.string().min(1).default(deepsweImageFile),
	site: z.url().default(deepsweSite),
	file: z.string().min(1).default(deepswePublishedFile),
});
type Option = z.infer<typeof Option>;

const TrialRow = z.looseObject({
	task_name: z.string(),
	model: z.string(),
	reasoning_effort: z.string().nullable(),
	included_in_score: z.boolean(),
	passed: z.boolean(),
});
type TrialRow = z.infer<typeof TrialRow>;

interface Answer {
	status: number;
	isDone: boolean;
	text: string;
}

const rowKey = "rows";
const TrialFile = z.looseObject({ [rowKey]: z.array(TrialRow) });

const optionOf = (): Option | undefined => {
	try {
		const parsed = parseArgs({
			options: {
				commit: { type: "string" },
				"image-file": { type: "string" },
				site: { type: "string" },
				file: { type: "string" },
			},
			strict: true,
		});
		return Option.parse(parsed.values);
	} catch {
		return undefined;
	}
};

const unavailable = (detail: Record<string, string>): CalibrationError =>
	new CalibrationError(CalibrationErrorCode.publishedUnavailable, { detail });

const answerOf = async (address: string): Promise<Answer> => {
	try {
		const answer = await fetch(address);
		return {
			status: answer.status,
			isDone: answer.ok,
			text: await answer.text(),
		};
	} catch {
		throw unavailable({ address, reason: "unreachable" });
	}
};

const jsonOf = (text: string): unknown => {
	try {
		return JSON.parse(text);
	} catch {
		return undefined;
	}
};

const trialListOf = async (site: string): Promise<TrialRow[]> => {
	const address = new URL(trialPath, site).href;
	const answer = await answerOf(address);
	if (!answer.isDone) {
		throw unavailable({ address, reason: `status_${answer.status}` });
	}
	const parsed = TrialFile.safeParse(jsonOf(answer.text));
	if (!parsed.success) {
		throw unavailable({ address, reason: "malformed" });
	}
	return parsed.data[rowKey];
};

const isCounted = (row: TrialRow, model: PublishedModel): boolean =>
	row.model === model &&
	row.reasoning_effort === PUBLISHED_LEVEL &&
	row.included_in_score;

const trialOf = (
	rowList: TrialRow[],
	model: PublishedModel,
): PublishedTrial => {
	const countedList = rowList.filter((row) => isCounted(row, model));
	return {
		trial: countedList.length,
		passed: countedList.filter((row) => row.passed).length,
	};
};

const publishedOf = async (option: Option): Promise<Published> => {
	const imageFile = await readImageFile(option["image-file"]);
	if (imageFile.commit !== option.commit) {
		throw new DeepsweError(DeepsweErrorCode.imageStale, {
			detail: { commit: imageFile.commit },
		});
	}
	const rowList = await trialListOf(option.site);
	const scenario: Published["scenario"] = {};
	for (const task of Object.keys(imageFile.image).sort()) {
		const taskRowList = rowList.filter((row) => row.task_name === task);
		if (taskRowList.length === 0) {
			throw unavailable({ scenario: task });
		}
		scenario[task] = {
			[PublishedModel.opus]: trialOf(taskRowList, PublishedModel.opus),
			[PublishedModel.sonnet]: trialOf(taskRowList, PublishedModel.sonnet),
		};
	}
	return Published.parse({
		version: 1,
		commit: option.commit,
		release: PUBLISHED_RELEASE,
		level: PUBLISHED_LEVEL,
		scenario,
	});
};

const main = async (): Promise<number> => {
	const option = optionOf();
	if (option === undefined) {
		return refuseUsage(usage);
	}
	try {
		const published = await publishedOf(option);
		const path = resolve(option.file);
		await writeFile(path, `${JSON.stringify(published, null, "\t")}\n`);
		process.stdout.write(
			`${JSON.stringify({ file: path, count: Object.keys(published.scenario).length })}\n`,
		);
		return ExitCode.done;
	} catch (error) {
		return report(error);
	}
};

process.exitCode = await main();
