import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { z } from "zod";
import { defaultDirectory, ExitCode, refuseUsage, report } from "./command.ts";
import { PinOption, pinOf } from "./deepswe.ts";
import { prepare, runNameOf } from "./prepare.ts";

const usage =
	"Usage: node evals/src/admit.ts <scenario> [--directory <directory>] [--commit <commit>] [--image-file <file>]";

const Option = z.object({
	scenario: z.tuple([z.string().min(1)]),
	option: PinOption.extend({
		directory: z.string().min(1).default(defaultDirectory),
	}),
});
type Option = z.infer<typeof Option>;

const optionOf = (): Option | undefined => {
	try {
		const parsed = parseArgs({
			allowPositionals: true,
			options: {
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

const admitScenario = async (option: Option): Promise<number> => {
	const prepared = await prepare({
		scenario: option.scenario[0],
		directory: join(resolve(option.option.directory), runNameOf(new Date())),
		pin: pinOf(option.option),
	});
	process.stdout.write(
		`${JSON.stringify({ directory: prepared.output, result: prepared.admission.result })}\n`,
	);
	return ExitCode.done;
};

const main = async (): Promise<number> => {
	const option = optionOf();
	if (option === undefined) {
		return refuseUsage(usage);
	}
	try {
		return await admitScenario(option);
	} catch (error) {
		return report(error);
	}
};

process.exitCode = await main();
