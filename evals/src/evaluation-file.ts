import { createHash } from "node:crypto";
import { readdir, readFile, stat } from "node:fs/promises";
import { basename, join } from "node:path";
import { z } from "zod";
import {
	type Arm,
	ArmFormatKind,
	DeepsweError,
	DeepsweErrorCode,
	Evaluation,
	EvaluationError,
	EvaluationErrorCode,
	SetKind,
} from "./contract.ts";
import { DEEPSWE_COMMIT, taskFile, taskFileListOf } from "./deepswe.ts";
import { FetchOption, fetchDeepswe } from "./deepswe-fetch.ts";
import { taskNameOf } from "./deepswe-task.ts";
import { drawSubset } from "./subset.ts";

export interface SetOption {
	root: string;
	imageFile: string;
}

export interface ScenarioSet {
	commit: string;
	pathList: string[];
}

const scenarioFile = "scenario.json";
const recordFile = "task.md";

const invalidFile = (path: string, reason: string): EvaluationError =>
	new EvaluationError(EvaluationErrorCode.fileInvalid, {
		detail: { path, reason },
	});

const issueOf = (error: z.ZodError): EvaluationError => {
	const issue = error.issues[0];
	const pathList = (issue?.path ?? []).map(String);
	if (issue?.code === "unrecognized_keys") {
		return invalidFile([...pathList, ...issue.keys].join("."), "unknown_key");
	}
	const reason = issue?.code === "custom" ? issue.message : issue?.code;
	return invalidFile(pathList.join("."), reason ?? "invalid");
};

const isFile = async (path: string): Promise<boolean> => {
	try {
		return (await stat(path)).isFile();
	} catch {
		return false;
	}
};

export const parseEvaluation = (value: unknown): Evaluation => {
	const parsed = Evaluation.safeParse(value);
	if (!parsed.success) {
		throw issueOf(parsed.error);
	}
	return parsed.data;
};

export const readEvaluation = async (path: string): Promise<Evaluation> => {
	const text = await readFile(z.parse(z.string(), path), "utf8").catch(() => {
		throw invalidFile("", "missing");
	});
	try {
		return parseEvaluation(JSON.parse(text));
	} catch (error) {
		throw error instanceof SyntaxError
			? invalidFile("", "malformed_json")
			: error;
	}
};

const directoryListOf = async (path: string): Promise<string[]> => {
	const pathList: string[] = [];
	const entryList = await readdir(path, { withFileTypes: true }).catch(
		() => [],
	);
	for (const entry of entryList.filter((item) => item.isDirectory())) {
		const directory = join(path, entry.name);
		const isScenario =
			(await isFile(join(directory, scenarioFile))) ||
			(await isFile(join(directory, taskFile)));
		if (isScenario) {
			pathList.push(directory);
		}
	}
	return pathList.sort();
};

const requiredListOf = async (path: string): Promise<string[]> => {
	const pathList = await directoryListOf(path);
	if (pathList.length === 0) {
		throw new EvaluationError(EvaluationErrorCode.setEmpty, {
			detail: { path },
		});
	}
	return pathList;
};

const requireUniqueName = (commit: string, idList: string[]): void => {
	const seen = new Set<string>();
	for (const id of idList) {
		const name = taskNameOf(commit, id);
		if (seen.has(name)) {
			throw new DeepsweError(DeepsweErrorCode.nameDuplicated, {
				detail: { name },
			});
		}
		seen.add(name);
	}
};

export const scenarioSetOf = async (
	evaluation: Evaluation,
	option: SetOption,
): Promise<ScenarioSet> => {
	const set = z.parse(z.custom<Evaluation>(), evaluation).set;
	if (set.kind === SetKind.directory) {
		return { commit: "", pathList: await requiredListOf(set.path) };
	}
	const commit = set.commit ?? DEEPSWE_COMMIT;
	const pin = FetchOption.parse({
		commit,
		root: option.root,
		"image-file": option.imageFile,
	});
	const directory = await fetchDeepswe(pin);
	const fileList = await taskFileListOf(pin);
	if (set.size > fileList.length) {
		throw invalidFile("set.size", "too_big");
	}
	const idList = drawSubset(fileList, { seed: commit, count: set.size });
	requireUniqueName(commit, idList);
	return {
		commit,
		pathList: idList.map((id) => join(directory, "tasks", id)),
	};
};

const digestOfFile = async (path: string): Promise<string> =>
	`sha256:${createHash("sha256")
		.update(await readFile(path))
		.digest("hex")}`;

export const recordDigestOf = async (
	arm: Arm,
	pathList: string[],
): Promise<Record<string, string>> => {
	const input = z.parse(z.custom<Arm>(), arm);
	if (input.format.kind !== ArmFormatKind.record) {
		return {};
	}
	const digestByName: Record<string, string> = {};
	for (const name of z
		.parse(z.array(z.string()), pathList)
		.map((path) => basename(path))) {
		const path = join(input.format.path, name, recordFile);
		if (!(await isFile(path))) {
			throw new EvaluationError(EvaluationErrorCode.formatMissing, {
				detail: { arm: input.name, scenario: name },
			});
		}
		digestByName[name] = await digestOfFile(path);
	}
	return digestByName;
};

export const storedOf = async (
	evaluation: Evaluation,
	set: ScenarioSet,
): Promise<Evaluation> => {
	const input = z.parse(z.custom<Evaluation>(), evaluation);
	const armList: Arm[] = [];
	for (const arm of input.arm) {
		const digest = await recordDigestOf(arm, set.pathList);
		armList.push(
			arm.format.kind === ArmFormatKind.record
				? { ...arm, format: { ...arm.format, digest } }
				: arm,
		);
	}
	const stored = {
		...input,
		set:
			input.set.kind === SetKind.deepswe
				? { ...input.set, commit: z.parse(z.custom<ScenarioSet>(), set).commit }
				: input.set,
		arm: armList,
	};
	return Evaluation.parse(stored);
};

export const runNameOf = (date: Date): string => {
	const text = date.toISOString();
	return `${text.slice(0, 19).replaceAll("-", "").replaceAll(":", "")}Z`;
};

export const requireSameRecord = (
	stored: Evaluation,
	next: Evaluation,
): void => {
	const input = z.parse(z.custom<Evaluation>(), stored);
	const nextArmList = z.parse(z.custom<Evaluation>(), next).arm;
	for (const arm of input.arm) {
		const before =
			arm.format.kind === ArmFormatKind.record ? arm.format.digest : {};
		const after = nextArmList.find((item) => item.name === arm.name)?.format;
		const now = after?.kind === ArmFormatKind.record ? after.digest : {};
		const scenario = Object.keys(before ?? {}).find(
			(name) => now?.[name] !== before?.[name],
		);
		if (scenario !== undefined) {
			throw new EvaluationError(EvaluationErrorCode.formatChanged, {
				detail: { arm: arm.name, scenario },
			});
		}
	}
};
