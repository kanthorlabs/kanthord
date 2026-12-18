import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { parseClientConfig } from "@kanthord/contracts/src/v1/client.ts";
import { z } from "zod";
import { defaultDirectory, ExitCode, refuseUsage, report } from "./command.ts";
import {
	type Evaluation,
	EvaluationError,
	EvaluationErrorCode,
	SetKind,
} from "./contract.ts";
import { DEEPSWE_COMMIT, deepsweImageFile, deepsweRoot } from "./deepswe.ts";
import {
	parseEvaluation,
	readEvaluation,
	requireSameRecord,
	runNameOf,
	type ScenarioSet,
	scenarioSetOf,
	storedOf,
} from "./evaluation-file.ts";
import { stopClientIn } from "./execution.ts";
import { gradeFileIn, runEvaluation, slotDirectoryListOf } from "./run.ts";

const usage = [
	"Usage: node evals/src/evaluation.ts <file> --client <file> [--directory <directory>] [--root <directory>] [--image-file <file>]",
	"       node evals/src/evaluation.ts --resume <run> --client <file> [--size <n>] [--cost-limit <usd>] [--concurrency <n>] [--root <directory>] [--image-file <file>]",
].join("\n");
const evaluationFile = "evaluation.json";

const Count = z.coerce.number().int().min(1);

const Option = z
	.object({
		file: z.array(z.string().min(1)).max(1),
		option: z.strictObject({
			client: z.string().min(1),
			directory: z.string().min(1).optional(),
			root: z.string().min(1).default(deepsweRoot),
			"image-file": z.string().min(1).default(deepsweImageFile),
			resume: z.string().min(1).optional(),
			size: Count.optional(),
			"cost-limit": z.coerce.number().positive().optional(),
			concurrency: Count.optional(),
		}),
	})
	.refine(
		(value) =>
			(value.option.resume === undefined) === (value.file.length === 1),
	)
	.refine(
		(value) =>
			value.option.resume === undefined || value.option.directory === undefined,
	)
	.refine(
		(value) =>
			value.option.resume !== undefined ||
			[
				value.option.size,
				value.option["cost-limit"],
				value.option.concurrency,
			].every((item) => item === undefined),
	);
type Option = z.infer<typeof Option>;

interface StoredRun {
	evaluation: Evaluation;
	set: ScenarioSet;
	directory: string;
	client: string;
	imageFile: string;
}

const optionOf = (): Option | undefined => {
	try {
		const parsed = parseArgs({
			allowPositionals: true,
			options: {
				client: { type: "string" },
				directory: { type: "string" },
				root: { type: "string" },
				"image-file": { type: "string" },
				resume: { type: "string" },
				size: { type: "string" },
				"cost-limit": { type: "string" },
				concurrency: { type: "string" },
			},
			strict: true,
		});
		return Option.parse({ file: parsed.positionals, option: parsed.values });
	} catch {
		return undefined;
	}
};

const isFile = async (path: string): Promise<boolean> => {
	try {
		return (await stat(path)).isFile();
	} catch {
		return false;
	}
};

const writeStored = async (
	directory: string,
	evaluation: Evaluation,
): Promise<void> => {
	await mkdir(directory, { recursive: true });
	await writeFile(
		join(directory, evaluationFile),
		`${JSON.stringify(evaluation, null, "\t")}\n`,
	);
};

const clientOf = async (option: Option): Promise<string> => {
	const client = await readFile(resolve(option.option.client), "utf8");
	parseClientConfig(client, option.option.client);
	return client;
};

const runStored = async (stored: StoredRun): Promise<number> => {
	const abort = new AbortController();
	process.once("SIGINT", () => abort.abort());
	process.once("SIGTERM", () => abort.abort());
	process.stdout.write(`${JSON.stringify({ directory: stored.directory })}\n`);
	await runEvaluation({
		evaluation: stored.evaluation,
		pathList: stored.set.pathList,
		directory: stored.directory,
		client: stored.client,
		pin: {
			commit: stored.set.commit || DEEPSWE_COMMIT,
			imageFile: stored.imageFile,
		},
		signal: abort.signal,
	});
	return ExitCode.done;
};

const evaluate = async (option: Option): Promise<number> => {
	const client = await clientOf(option);
	const evaluation = await readEvaluation(resolve(option.file[0] ?? ""));
	const imageFile = resolve(option.option["image-file"]);
	const set = await scenarioSetOf(evaluation, {
		root: resolve(option.option.root),
		imageFile,
	});
	const stored = await storedOf(evaluation, set);
	const directory = join(
		resolve(option.option.directory ?? defaultDirectory),
		runNameOf(new Date()),
	);
	await writeStored(directory, stored);
	return runStored({ evaluation: stored, set, directory, client, imageFile });
};

const storedIn = async (directory: string): Promise<Evaluation> => {
	const path = join(directory, evaluationFile);
	if (!(await isFile(path))) {
		throw new EvaluationError(EvaluationErrorCode.runUnknown, {
			detail: { path: directory },
		});
	}
	return readEvaluation(path);
};

const resumedOf = (stored: Evaluation, option: Option): Evaluation => {
	const size = option.option.size;
	const isSmaller =
		stored.set.kind === SetKind.deepswe &&
		size !== undefined &&
		size < stored.set.size;
	if (isSmaller) {
		throw new EvaluationError(EvaluationErrorCode.sizeSmaller, {
			detail: { size },
		});
	}
	return parseEvaluation({
		...stored,
		set: size === undefined ? stored.set : { ...stored.set, size },
		cost_limit_usd: option.option["cost-limit"] ?? stored.cost_limit_usd,
		concurrency: option.option.concurrency ?? stored.concurrency,
	});
};

const stopLeftClient = async (directory: string): Promise<void> => {
	for (const slot of await slotDirectoryListOf(directory)) {
		const isOpen =
			(await isFile(join(slot, "client.json"))) &&
			(await gradeFileIn(slot)) === undefined;
		if (isOpen) {
			await stopClientIn(slot);
		}
	}
};

const resume = async (option: Option): Promise<number> => {
	const client = await clientOf(option);
	const directory = resolve(option.option.resume ?? "");
	const stored = await storedIn(directory);
	const evaluation = resumedOf(stored, option);
	const imageFile = resolve(option.option["image-file"]);
	const set = await scenarioSetOf(evaluation, {
		root: resolve(option.option.root),
		imageFile,
	});
	const next = await storedOf(evaluation, set);
	requireSameRecord(stored, next);
	await writeStored(directory, next);
	await stopLeftClient(directory);
	return runStored({ evaluation: next, set, directory, client, imageFile });
};

const main = async (): Promise<number> => {
	const option = optionOf();
	if (option === undefined) {
		return refuseUsage(usage);
	}
	try {
		return option.option.resume === undefined
			? await evaluate(option)
			: await resume(option);
	} catch (error) {
		return report(error);
	}
};

process.exitCode = await main();
