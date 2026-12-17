import { parseArgs } from "node:util";
import { z } from "zod";
import { ExitCode, refuseUsage, report } from "./command.ts";
import {
	DeepsweOption,
	deepsweOptionConfig,
	taskFileListOf,
} from "./deepswe.ts";
import { drawSubset } from "./subset.ts";

const usage =
	"Usage: node evals/src/draw.ts <count> [--commit <commit>] [--root <directory>]";

const Option = z.object({
	count: z.tuple([z.coerce.number().int().positive()]),
	option: DeepsweOption,
});
type Option = z.infer<typeof Option>;

const optionOf = (): Option | undefined => {
	try {
		const parsed = parseArgs({
			allowPositionals: true,
			options: deepsweOptionConfig,
			strict: true,
		});
		return Option.parse({ count: parsed.positionals, option: parsed.values });
	} catch {
		return undefined;
	}
};

const main = async (): Promise<number> => {
	const option = optionOf();
	if (option === undefined) {
		return refuseUsage(usage);
	}
	try {
		const fileList = await taskFileListOf(option.option);
		const idList = drawSubset(fileList, {
			seed: option.option.commit,
			count: option.count[0],
		});
		process.stdout.write(idList.map((id) => `${id}\n`).join(""));
		return ExitCode.done;
	} catch (error) {
		return report(error);
	}
};

process.exitCode = await main();
