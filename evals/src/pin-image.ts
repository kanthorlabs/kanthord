import { writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { ExitCode, refuseUsage, report } from "./command.ts";
import {
	DeepsweError,
	DeepsweErrorCode,
	DeepsweImageFile,
} from "./contract.ts";
import {
	DeepsweOption,
	deepsweOptionConfig,
	taskFileListOf,
} from "./deepswe.ts";
import { Registry } from "./registry.ts";

const usage =
	"Usage: node evals/src/pin-image.ts [--commit <commit>] [--root <directory>] [--image-file <file>]";

const optionOf = (): DeepsweOption | undefined => {
	try {
		const parsed = parseArgs({ options: deepsweOptionConfig, strict: true });
		return DeepsweOption.parse(parsed.values);
	} catch {
		return undefined;
	}
};

const reasonOf = (error: unknown): string =>
	error instanceof Error ? error.message : String(error);

const imageByTaskOf = async (
	option: DeepsweOption,
): Promise<Record<string, string>> => {
	const registry = new Registry();
	const imageByTask: Record<string, string> = {};
	for (const file of await taskFileListOf(option)) {
		const task = file.task.metadata.task_id;
		imageByTask[task] = await registry
			.digestOf(file.task.environment.docker_image)
			.catch((error: unknown) => {
				throw new DeepsweError(DeepsweErrorCode.imageUnavailable, {
					detail: { task, reason: reasonOf(error) },
				});
			});
	}
	return imageByTask;
};

const main = async (): Promise<number> => {
	const option = optionOf();
	if (option === undefined) {
		return refuseUsage(usage);
	}
	try {
		const imageFile = DeepsweImageFile.parse({
			version: 1,
			commit: option.commit,
			image: await imageByTaskOf(option),
		});
		const path = resolve(option["image-file"]);
		await writeFile(path, `${JSON.stringify(imageFile, null, "\t")}\n`);
		process.stdout.write(
			`${JSON.stringify({ file: path, count: Object.keys(imageFile.image).length })}\n`,
		);
		return ExitCode.done;
	} catch (error) {
		return report(error);
	}
};

process.exitCode = await main();
