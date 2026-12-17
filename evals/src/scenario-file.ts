import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { basename, join, relative, resolve, sep } from "node:path";
import { readRecord } from "@kanthord/contracts/src/v1/record.ts";
import { parseRepository } from "@kanthord/contracts/src/v1/repository.ts";
import type { z } from "zod";
import {
	Scenario,
	ScenarioError,
	ScenarioErrorCode,
	ScenarioName,
	ScenarioTask,
} from "./contract.ts";

export interface ScenarioDirectory {
	name: string;
	path: string;
	scenario: Scenario;
	task: ScenarioTask;
	digest: string;
	source: string;
	position: string;
}

const scenarioFile = "scenario.json";
const taskFile = "task.md";
const positionSeparator = "#";
const fileProtocol = "file";

const invalid = (path: string, reason: string): ScenarioError =>
	new ScenarioError(ScenarioErrorCode.recordInvalid, {
		detail: { path, reason },
	});

const issueOf = (error: z.ZodError): ScenarioError => {
	const issue = error.issues[0];
	const pathList = (issue?.path ?? []).map(String);
	if (issue?.code === "unrecognized_keys") {
		return invalid([...pathList, ...issue.keys].join("."), "unknown_key");
	}
	const reason = issue?.code === "custom" ? issue.message : issue?.code;
	return invalid(pathList.join("."), reason ?? "invalid");
};

const readText = async (path: string, name: string): Promise<string> => {
	try {
		return await readFile(path, "utf8");
	} catch {
		throw invalid(name, "missing");
	}
};

const parseJson = (text: string): unknown => {
	try {
		return JSON.parse(text);
	} catch {
		throw invalid("", "malformed_json");
	}
};

const requiredFileList = [
	"reference.patch",
	"environment/Containerfile",
	"verifier/Containerfile",
];

const requireFile = async (path: string): Promise<void> => {
	const fileList = await fileListOf(path);
	const missing = requiredFileList.find((file) => !fileList.includes(file));
	if (missing !== undefined) {
		throw invalid(missing, "missing");
	}
};

const readScenarioJson = async (path: string): Promise<Scenario> => {
	const value = parseJson(
		await readText(join(path, scenarioFile), scenarioFile),
	);
	const parsed = Scenario.safeParse(value);
	if (!parsed.success) {
		throw issueOf(parsed.error);
	}
	return parsed.data;
};

export const scenarioTaskDefinition = {
	entity: "task",
	schema: ScenarioTask,
	sectionList: ["requirement", "criterion"],
};

const fileListOf = async (path: string): Promise<string[]> => {
	const entryList = await readdir(path, {
		recursive: true,
		withFileTypes: true,
	});
	return entryList
		.filter((entry) => entry.isFile())
		.map((entry) =>
			relative(path, join(entry.parentPath, entry.name)).split(sep).join("/"),
		)
		.sort();
};

export const digestOf = async (path: string): Promise<string> => {
	const hash = createHash("sha256");
	for (const file of await fileListOf(path)) {
		const content = await readFile(join(path, file));
		hash.update(`${file}\n${content.length}\n`);
		hash.update(content);
	}
	return `sha256:${hash.digest("hex")}`;
};

export const readScenario = async (
	scenarioPath: string,
): Promise<ScenarioDirectory> => {
	const path = resolve(scenarioPath);
	const name = ScenarioName.safeParse(basename(path));
	if (!name.success) {
		throw invalid("name", name.error.issues[0]?.message ?? "invalid");
	}
	const scenario = await readScenarioJson(path);
	const task = readRecord(
		scenarioTaskDefinition,
		await readText(join(path, taskFile), taskFile),
	);
	await requireFile(path);
	const binding = scenario.repository;
	const repository = parseRepository(binding);
	if (repository.protocol !== fileProtocol) {
		throw invalid("repository", "protocol_refused");
	}
	return {
		name: name.data,
		path,
		scenario,
		task,
		digest: await digestOf(path),
		source: binding.slice(0, binding.indexOf(positionSeparator)),
		position: repository.position,
	};
};
