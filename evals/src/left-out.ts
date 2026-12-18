import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { ErrorCode } from "@kanthord/contracts/src/v1/agent.ts";
import { ClientErrorCode } from "@kanthord/contracts/src/v1/client.ts";
import {
	type Execution,
	executionDefinition,
} from "@kanthord/contracts/src/v1/execution.ts";
import { MissionErrorCode } from "@kanthord/contracts/src/v1/mission.ts";
import { readRecord } from "@kanthord/contracts/src/v1/record.ts";
import { RepositoryErrorCode } from "@kanthord/contracts/src/v1/repository.ts";
import { z } from "zod";
import {
	ErrorCodeText,
	EvaluationErrorCode,
	GradeErrorCode,
} from "./contract.ts";

export const leftOutCodeList: readonly string[] = [
	ErrorCode.providerFailed,
	ErrorCode.modelUnknown,
	ErrorCode.thinkingUnsupported,
	ErrorCode.modelUnpriced,
	ErrorCode.engineUnavailable,
	ErrorCode.imageMissing,
	ErrorCode.networkUnknown,
	RepositoryErrorCode.fetchFailed,
	RepositoryErrorCode.cloneFailed,
	ClientErrorCode.clientStopped,
	ClientErrorCode.lockLost,
	MissionErrorCode.executionHeartbeatLost,
	ClientErrorCode.executionUnexpected,
	GradeErrorCode.rewardMissing,
	GradeErrorCode.rewardMismatch,
	EvaluationErrorCode.executionAbandoned,
	GradeErrorCode.branchAmbiguous,
];

const rootDirectory = "root";
const recordFile = "record.md";
const taskPrefix = "task_";
const executionPrefix = "execution_";

export const errorCodeOf = (error: string | null): string | undefined => {
	const text = z.parse(z.string().nullable(), error) ?? "";
	const code = (text.split("\n")[0] ?? "").split(" ")[0] ?? "";
	return ErrorCodeText.safeParse(code).success ? code : undefined;
};

const childListOf = async (path: string, prefix: string): Promise<string[]> =>
	(await readdir(path).catch(() => []))
		.filter((name) => name.startsWith(prefix))
		.map((name) => join(path, name));

const recordPathListOf = async (directory: string): Promise<string[]> => {
	const taskList = await childListOf(
		join(directory, rootDirectory, "task"),
		taskPrefix,
	);
	const executionList = await Promise.all(
		taskList.map((task) =>
			childListOf(join(task, "execution"), executionPrefix),
		),
	);
	return executionList.flat().map((path) => join(path, recordFile));
};

export const executionListOf = async (
	directory: string,
): Promise<Execution[]> => {
	const executionList: Execution[] = [];
	for (const path of await recordPathListOf(z.parse(z.string(), directory))) {
		const text = await readFile(path, "utf8").catch(() => undefined);
		executionList.push(
			...(text === undefined ? [] : [readRecord(executionDefinition, text)]),
		);
	}
	return executionList;
};
