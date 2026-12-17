import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { parseClientConfig } from "@kanthord/contracts/src/v1/client.ts";
import { z } from "zod";
import { defaultDirectory, ExitCode, refuseUsage, report } from "./command.ts";
import { PinOption, pinOf } from "./deepswe.ts";
import { execute } from "./execution.ts";
import { grade } from "./grade.ts";
import { removeImageList } from "./image.ts";
import { prepare, runNameOf } from "./prepare.ts";

const usage =
	"Usage: node evals/src/scenario.ts <scenario> --client <file> [--directory <directory>] [--commit <commit>] [--image-file <file>]";
const executionDirectory = "1";

const Option = z.object({
	scenario: z.tuple([z.string().min(1)]),
	option: PinOption.extend({
		client: z.string().min(1),
		directory: z.string().min(1).default(defaultDirectory),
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
				commit: { type: "string" },
				"image-file": { type: "string" },
			},
			strict: true,
		});
		return Option.parse({
			scenario: parsed.positionals,
			option: parsed.values,
		});
	} catch {
		return undefined;
	}
};

const runScenario = async (option: Option): Promise<number> => {
	const client = await readFile(resolve(option.option.client), "utf8");
	parseClientConfig(client, option.option.client);
	const prepared = await prepare({
		scenario: option.scenario[0],
		directory: join(resolve(option.option.directory), runNameOf(new Date())),
		pin: pinOf(option.option),
	});
	const directory = join(prepared.output, executionDirectory);
	const started = await execute({ prepared, client, directory });
	const result = await grade({ prepared, started, directory });
	await removeImageList(prepared.removalList);
	process.stdout.write(
		`${JSON.stringify({ directory: prepared.output, result: result.result })}\n`,
	);
	return ExitCode.done;
};

const main = async (): Promise<number> => {
	const option = optionOf();
	if (option === undefined) {
		return refuseUsage(usage);
	}
	try {
		return await runScenario(option);
	} catch (error) {
		return report(error);
	}
};

process.exitCode = await main();
