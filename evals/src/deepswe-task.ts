import { createHash } from "node:crypto";
import { stat, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { KanthordError } from "@kanthord/contracts/src/error.ts";
import { readRecord, writeRecord } from "@kanthord/contracts/src/v1/record.ts";
import { trimSection } from "@kanthord/contracts/src/v1/section.ts";
import { z } from "zod";
import {
	DeepsweError,
	DeepsweErrorCode,
	type DeepsweTask,
	DeepsweTestList,
	ScenarioError,
	ScenarioErrorCode,
	type ScenarioTask,
} from "./contract.ts";
import {
	DEEPSWE_CRITERION,
	DEEPSWE_NAME_CONSTANT,
	invalidTask,
	jsonOf,
	parseTaskFile,
	readDeepsweToml,
	readImageFile,
	readTaskText,
} from "./deepswe.ts";
import { digestOf, scenarioTaskDefinition } from "./scenario-file.ts";
import { moveHeading } from "./statement.ts";
import type { TestNameList } from "./verifier.ts";

export interface PinParams {
	commit: string;
	imageFile: string;
}

export interface DeepsweTaskDirectory {
	name: string;
	path: string;
	toml: DeepsweTask;
	testList: TestNameList;
	statement: string;
	digest: string;
	imageDigest: string;
}

export interface TaskRecordParams {
	commit: string;
	output: string;
}

const configFile = "tests/config.json";
const instructionFile = "instruction.md";
const requiredFileList = ["solution/solution.patch", "tests/Dockerfile"];
const nameLength = 12;
const taskRecordFile = "task.md";
const failToPassPrefix = "[f2p] ";
const passToPassPrefix = "[p2p] ";

const requireFile = async (path: string): Promise<void> => {
	for (const file of requiredFileList) {
		const isFile = await stat(join(path, file)).then(
			(found) => found.isFile(),
			() => false,
		);
		if (!isFile) {
			throw invalidTask({ file, path: "", reason: "missing" });
		}
	}
};

const imageDigestOf = async (
	name: string,
	params: PinParams,
): Promise<string> => {
	const imageFile = await readImageFile(params.imageFile);
	if (imageFile.commit !== params.commit) {
		throw new DeepsweError(DeepsweErrorCode.imageStale, {
			detail: { commit: imageFile.commit },
		});
	}
	const digest = Object.hasOwn(imageFile.image, name)
		? imageFile.image[name]
		: undefined;
	if (digest === undefined) {
		throw new DeepsweError(DeepsweErrorCode.imageUnlisted, {
			detail: { task: name },
		});
	}
	return digest;
};

export const readDeepsweTask = async (
	taskPath: string,
	params: PinParams,
): Promise<DeepsweTaskDirectory> => {
	const path = z.parse(z.string(), taskPath);
	const name = basename(path);
	const toml = await readDeepsweToml(path);
	if (toml.metadata.task_id !== name) {
		throw invalidTask({
			file: "task.toml",
			path: "metadata.task_id",
			reason: "not_the_directory",
		});
	}
	const config = parseTaskFile(configFile, {
		schema: DeepsweTestList,
		value: jsonOf(await readTaskText(path, configFile), configFile),
	});
	const statement = moveHeading(await readTaskText(path, instructionFile));
	await requireFile(path);
	return {
		name,
		path,
		toml,
		testList: {
			fail_to_pass: config.f2p_node_ids.map(
				(test) => `${failToPassPrefix}${test}`,
			),
			pass_to_pass: config.p2p_node_ids.map(
				(test) => `${passToPassPrefix}${test}`,
			),
		},
		statement,
		digest: await digestOf(path),
		imageDigest: await imageDigestOf(name, params),
	};
};

export const taskNameOf = (commit: string, id: string): string =>
	createHash("sha256")
		.update(
			`${DEEPSWE_NAME_CONSTANT}:${z.parse(z.string(), commit)}:${z.parse(z.string(), id)}`,
		)
		.digest("hex")
		.slice(0, nameLength);

const changedOf = (reason: string): ScenarioError =>
	new ScenarioError(ScenarioErrorCode.requirementChanged, {
		detail: { reason },
	});

interface ReadBack {
	task: ScenarioTask;
	text: string;
}

const recordCodeOf = (error: unknown): string | undefined => {
	const list = error instanceof AggregateError ? error.errors : [error];
	return list.find((item) => item instanceof KanthordError)?.code;
};

const recordErrorOf = (error: unknown): unknown => {
	const code = recordCodeOf(error);
	return code === undefined ? error : changedOf(code);
};

const readBack = (task: ScenarioTask): ReadBack => {
	try {
		const text = writeRecord(scenarioTaskDefinition, task);
		return { task: readRecord(scenarioTaskDefinition, text), text };
	} catch (error) {
		throw recordErrorOf(error);
	}
};

export const writeTaskRecord = async (
	directory: DeepsweTaskDirectory,
	params: TaskRecordParams,
): Promise<ScenarioTask> => {
	const input = z.parse(z.custom<DeepsweTaskDirectory>(), directory);
	const task: ScenarioTask = {
		name: taskNameOf(params.commit, input.name),
		label: { worker: "coder" },
		verification: [],
		requirement: input.statement,
		criterion: DEEPSWE_CRITERION,
	};
	const read = readBack(task);
	if (read.task.requirement !== trimSection(input.statement)) {
		throw changedOf("different");
	}
	await writeFile(join(params.output, taskRecordFile), read.text);
	return read.task;
};
