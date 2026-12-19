import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { parseClientConfig } from "@kanthord/contracts/src/v1/client.ts";
import { z } from "zod";
import { ExitCode, refuseUsage, report } from "./command.ts";
import { ScenarioName } from "./contract.ts";
import { DeepsweOption, deepsweOptionConfig } from "./deepswe.ts";
import { writeFormat } from "./writer.ts";

const usage =
	"Usage: node evals/src/write.ts --name <name> --size <n> --client <file> [--directory <directory>] [--commit <commit>] [--root <directory>] [--image-file <file>]";

const defaultFormatDirectory = resolve(
	import.meta.dirname,
	"..",
	"..",
	".dev",
	"format",
);

const Option = DeepsweOption.extend({
	name: ScenarioName,
	size: z.coerce.number().int().min(1),
	client: z.string().min(1),
	directory: z.string().min(1).default(defaultFormatDirectory),
});
type Option = z.infer<typeof Option>;

const optionOf = (): Option | undefined => {
	try {
		const parsed = parseArgs({
			options: {
				...deepsweOptionConfig,
				name: { type: "string" },
				size: { type: "string" },
				client: { type: "string" },
				directory: { type: "string" },
			},
			strict: true,
		});
		return Option.parse(parsed.values);
	} catch {
		return undefined;
	}
};

const writeSummary = async (option: Option): Promise<number> => {
	const client = parseClientConfig(
		await readFile(option.client, "utf8"),
		option.client,
	);
	const summary = await writeFormat({
		name: option.name,
		size: option.size,
		directory: resolve(option.directory),
		client,
		deepswe: {
			commit: option.commit,
			root: option.root,
			"image-file": resolve(option["image-file"]),
		},
	});
	process.stdout.write(`${JSON.stringify(summary)}\n`);
	return ExitCode.done;
};

const main = async (): Promise<number> => {
	const option = optionOf();
	if (option === undefined) {
		return refuseUsage(usage);
	}
	try {
		return await writeSummary(option);
	} catch (error) {
		return report(error);
	}
};

process.exitCode = await main();
