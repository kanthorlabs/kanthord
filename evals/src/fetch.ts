import { parseArgs } from "node:util";
import { ExitCode, refuseUsage, report } from "./command.ts";
import { deepsweOptionConfig } from "./deepswe.ts";
import { FetchOption, fetchDeepswe } from "./deepswe-fetch.ts";

const usage =
	"Usage: node evals/src/fetch.ts [--address <address>] [--commit <commit>] [--root <directory>]";

const optionOf = (): FetchOption | undefined => {
	try {
		const parsed = parseArgs({
			options: { ...deepsweOptionConfig, address: { type: "string" } },
			strict: true,
		});
		return FetchOption.parse(parsed.values);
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
		const directory = await fetchDeepswe(option);
		process.stdout.write(`${JSON.stringify({ directory })}\n`);
		return ExitCode.done;
	} catch (error) {
		return report(error);
	}
};

process.exitCode = await main();
