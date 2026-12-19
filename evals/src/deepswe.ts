import { readdir, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { Commit } from "@kanthord/contracts/src/v1/agent.ts";
import { parse } from "smol-toml";
import { z } from "zod";
import {
	DeepsweError,
	DeepsweErrorCode,
	DeepsweImageFile,
	DeepsweTask,
} from "./contract.ts";

export const DEEPSWE_COMMIT = "0b9fabbb63b9104d678fe965e1632f2dd9eaa2ea";
export const DEEPSWE_ADDRESS = "https://github.com/datacurve-ai/deep-swe";
export const DEEPSWE_CRITERION = "The requirement is met.";
export const DEEPSWE_NAME_CONSTANT = "kanthord-deepswe-task-name";
export const deepsweRoot = resolve(
	import.meta.dirname,
	"..",
	"..",
	".dev",
	"deepswe",
);
export const deepsweImageFile = resolve(
	import.meta.dirname,
	"deepswe-image.json",
);

export const deepswePublishedFile = resolve(
	import.meta.dirname,
	"deepswe-published.json",
);

export const taskFile = "task.toml";
const taskDirectory = "tasks";

export const DeepsweOption = z.strictObject({
	commit: Commit.default(DEEPSWE_COMMIT),
	root: z.string().min(1).default(deepsweRoot),
	"image-file": z.string().min(1).default(deepsweImageFile),
});
export type DeepsweOption = z.infer<typeof DeepsweOption>;

export const PinOption = DeepsweOption.pick({
	commit: true,
	"image-file": true,
});
export type PinOption = z.infer<typeof PinOption>;

export interface Pin {
	commit: string;
	imageFile: string;
}

export const pinOf = (option: PinOption): Pin => {
	const input = z.object(PinOption.shape).parse(option);
	return { commit: input.commit, imageFile: resolve(input["image-file"]) };
};

export const deepsweOptionConfig = {
	commit: { type: "string" },
	root: { type: "string" },
	"image-file": { type: "string" },
} as const;

export interface DeepsweTaskFile {
	path: string;
	task: DeepsweTask;
}

export const invalidTask = (detail: Record<string, string>): DeepsweError =>
	new DeepsweError(DeepsweErrorCode.taskInvalid, { detail });

const issueDetailOf = (file: string, error: z.ZodError) => {
	const issue = error.issues[0];
	return {
		file,
		path: (issue?.path ?? []).map(String).join("."),
		reason: issue?.code === "custom" ? issue.message : (issue?.code ?? ""),
	};
};

export interface TaskFileParams<Schema extends z.ZodType> {
	schema: Schema;
	value: unknown;
}

export const parseTaskFile = <Schema extends z.ZodType>(
	file: string,
	params: TaskFileParams<Schema>,
): z.output<Schema> => {
	const parsed = params.schema.safeParse(params.value);
	if (!parsed.success) {
		throw invalidTask(issueDetailOf(file, parsed.error));
	}
	return parsed.data;
};

const readText = async (path: string, file: string): Promise<string> => {
	try {
		return await readFile(path, "utf8");
	} catch {
		throw invalidTask({ file, path: "", reason: "missing" });
	}
};

const tomlOf = (text: string, file: string): unknown => {
	try {
		return parse(text);
	} catch {
		throw invalidTask({ file, path: "", reason: "malformed_toml" });
	}
};

export const jsonOf = (text: string, file: string): unknown => {
	try {
		return JSON.parse(text);
	} catch {
		throw invalidTask({ file, path: "", reason: "malformed_json" });
	}
};

export const readTaskText = (path: string, file: string): Promise<string> =>
	readText(join(path, file), file);

export const readDeepsweToml = async (path: string): Promise<DeepsweTask> =>
	parseTaskFile(taskFile, {
		schema: DeepsweTask,
		value: tomlOf(await readTaskText(path, taskFile), taskFile),
	});

export const fetchDirectoryOf = (option: DeepsweOption): string =>
	join(resolve(option.root), option.commit);

export const taskFileListOf = async (
	option: DeepsweOption,
): Promise<DeepsweTaskFile[]> => {
	const directory = join(fetchDirectoryOf(option), taskDirectory);
	const entryList = await readdir(directory, { withFileTypes: true });
	const pathList = entryList
		.filter((entry) => entry.isDirectory())
		.map((entry) => join(directory, entry.name))
		.sort();
	const fileList: DeepsweTaskFile[] = [];
	for (const path of pathList) {
		fileList.push({ path, task: await readDeepsweToml(path) });
	}
	return fileList;
};

export const readImageFile = async (path: string): Promise<DeepsweImageFile> =>
	parseTaskFile(path, {
		schema: DeepsweImageFile,
		value: jsonOf(await readText(path, path), path),
	});
