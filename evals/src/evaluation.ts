import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { parseClientConfig } from "@kanthord/contracts/src/v1/client.ts";
import { z } from "zod";
import { defaultDirectory, ExitCode, refuseUsage, report } from "./command.ts";
import { DEEPSWE_COMMIT, deepsweImageFile, deepsweRoot } from "./deepswe.ts";
import {
	readEvaluation,
	runNameOf,
	scenarioSetOf,
	storedOf,
} from "./evaluation-file.ts";
import { runEvaluation } from "./run.ts";

const usage =
	"Usage: node evals/src/evaluation.ts <file> --client <file> [--directory <directory>] [--root <directory>] [--image-file <file>]";
const evaluationFile = "evaluation.json";

const Option = z.object({
	file: z.tuple([z.string().min(1)]),
	option: z.strictObject({
		client: z.string().min(1),
		directory: z.string().min(1).default(defaultDirectory),
		root: z.string().min(1).default(deepsweRoot),
		"image-file": z.string().min(1).default(deepsweImageFile),
	}),
});
type Option = z.infer<typeof Option>;

const optionOf = (): Option | undefined => {
	try {
		const parsed = parseArgs({
			allowPositionals: true,
			options: {
				client: { type: "string" },
				directory: { type: "string" },
				root: { type: "string" },
				"image-file": { type: "string" },
			},
			strict: true,
		});
		return Option.parse({ file: parsed.positionals, option: parsed.values });
	} catch {
		return undefined;
	}
};

const evaluate = async (option: Option): Promise<number> => {
	const client = await readFile(resolve(option.option.client), "utf8");
	parseClientConfig(client, option.option.client);
	const evaluation = await readEvaluation(resolve(option.file[0]));
	const imageFile = resolve(option.option["image-file"]);
	const set = await scenarioSetOf(evaluation, {
		root: resolve(option.option.root),
		imageFile,
	});
	const stored = await storedOf(evaluation, set);
	const directory = join(
		resolve(option.option.directory),
		runNameOf(new Date()),
	);
	await mkdir(directory, { recursive: true });
	await writeFile(
		join(directory, evaluationFile),
		`${JSON.stringify(stored, null, "\t")}\n`,
	);
	const abort = new AbortController();
	process.once("SIGINT", () => abort.abort());
	process.once("SIGTERM", () => abort.abort());
	process.stdout.write(`${JSON.stringify({ directory })}\n`);
	await runEvaluation({
		evaluation: stored,
		pathList: set.pathList,
		directory,
		client,
		pin: { commit: set.commit || DEEPSWE_COMMIT, imageFile },
		signal: abort.signal,
	});
	return ExitCode.done;
};

const main = async (): Promise<number> => {
	const option = optionOf();
	if (option === undefined) {
		return refuseUsage(usage);
	}
	try {
		return await evaluate(option);
	} catch (error) {
		return report(error);
	}
};

process.exitCode = await main();
