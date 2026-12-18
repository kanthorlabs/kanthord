import { readdir, readFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { readRecord } from "@kanthord/contracts/src/v1/record.ts";
import { z } from "zod";
import {
	type Arm,
	ArmFormatKind,
	type Evaluation,
	EvaluationError,
	EvaluationErrorCode,
	type Grade,
	GradeResult,
	modelDirectoryOf,
	ScenarioError,
	ScenarioErrorCode,
	type ScenarioTask,
} from "./contract.ts";
import { runExecution, type Started } from "./execution.ts";
import { grade, gradeLeftOut } from "./grade.ts";
import { removeImageList } from "./image.ts";
import { errorCodeOf, executionListOf, leftOutCodeList } from "./left-out.ts";
import { type DeepswePin, type Prepared, prepare } from "./prepare.ts";
import { scenarioTaskDefinition } from "./scenario-file.ts";

export interface RunParams {
	evaluation: Evaluation;
	pathList: string[];
	directory: string;
	client: string;
	pin: DeepswePin;
	signal: AbortSignal;
}

interface SlotJob {
	arm: Arm;
	model: string;
}

interface SlotParams {
	job: SlotJob;
	directory: string;
	prepared: Prepared;
	run: RunParams;
}

export interface GradeSlotParams {
	prepared: Prepared;
	started: Started | undefined;
}

interface PlaceParams {
	job: SlotJob;
	state: PoolState;
}

interface SettleParams {
	job: SlotJob;
	grade: Grade;
	queue: SlotJob[];
}

interface PoolParams {
	run: RunParams;
	state: PoolState;
}

interface PoolState {
	leftOutInRow: number;
	stop: Error | undefined;
	numberByVariant: Map<string, number>;
}

const recordFile = "task.md";
const leftOutInRowLimit = 2;

const childListOf = async (path: string): Promise<string[]> =>
	(await readdir(path, { withFileTypes: true }).catch(() => []))
		.filter((entry) => entry.isDirectory())
		.map((entry) => join(path, entry.name));

export const slotDirectoryListOf = async (
	runDirectory: string,
): Promise<string[]> => {
	let levelList = [z.parse(z.string(), runDirectory)];
	for (const _level of [0, 1, 2, 3]) {
		levelList = (await Promise.all(levelList.map(childListOf))).flat();
	}
	return levelList;
};

export const costOfRun = async (runDirectory: string): Promise<number> => {
	const directoryList = await slotDirectoryListOf(runDirectory);
	const executionList = (
		await Promise.all(directoryList.map(executionListOf))
	).flat();
	return executionList.reduce(
		(total, execution) => total + (execution.measurement?.llm?.cost ?? 0),
		0,
	);
};

const taskOf = async (arm: Arm, prepared: Prepared): Promise<ScenarioTask> => {
	if (arm.format.kind === ArmFormatKind.source) {
		return prepared.task;
	}
	const text = await readFile(
		join(arm.format.path, prepared.name, recordFile),
		"utf8",
	);
	const task = readRecord(scenarioTaskDefinition, text);
	return { ...task, name: prepared.fixedName ?? task.name };
};

const closedOf = async (directory: string, started: Started) =>
	(await executionListOf(directory)).find(
		(execution) =>
			execution.id === started.executionId && execution.ended_at !== undefined,
	);

export const gradeSlot = async (
	directory: string,
	params: GradeSlotParams,
): Promise<Grade> => {
	const started = params.started;
	const closed =
		started === undefined ? undefined : await closedOf(directory, started);
	const left = { prepared: params.prepared, started, directory };
	if (started === undefined || closed === undefined) {
		return gradeLeftOut({
			...left,
			error: EvaluationErrorCode.executionAbandoned,
		});
	}
	const code = errorCodeOf(closed.error);
	if (code !== undefined && leftOutCodeList.includes(code)) {
		return gradeLeftOut({ ...left, error: code });
	}
	return grade({ prepared: params.prepared, started, directory });
};

const runSlot = async (params: SlotParams): Promise<Grade> => {
	const { job, prepared, run } = params;
	const started = await runExecution({
		prepared,
		client: run.client,
		directory: params.directory,
		task: await taskOf(job.arm, prepared),
		model: job.model,
		workflow: job.arm.workflow,
		signal: run.signal,
	});
	return gradeSlot(params.directory, { prepared, started });
};

const variantKeyOf = (job: SlotJob): string =>
	`${job.arm.name}/${modelDirectoryOf(job.model)}`;

const slotDirectoryOf = (prepared: Prepared, params: PlaceParams): string => {
	const key = variantKeyOf(params.job);
	const number = (params.state.numberByVariant.get(key) ?? 0) + 1;
	params.state.numberByVariant.set(key, number);
	return join(
		prepared.output,
		params.job.arm.name,
		modelDirectoryOf(params.job.model),
		String(number),
	);
};

const jobListOf = (evaluation: Evaluation): SlotJob[] =>
	Array.from({ length: evaluation.repetition }, () =>
		evaluation.arm.flatMap((arm) =>
			evaluation.model.map((model) => ({ arm, model })),
		),
	).flat();

const settle = (state: PoolState, params: SettleParams): void => {
	if (params.grade.result !== GradeResult.leftOut) {
		state.leftOutInRow = 0;
		return;
	}
	state.leftOutInRow += 1;
	params.queue.unshift(params.job);
	if (state.leftOutInRow >= leftOutInRowLimit) {
		state.stop ??= new EvaluationError(EvaluationErrorCode.executionLeftOut, {
			detail: { error: params.grade.error ?? "" },
		});
	}
};

const stopOf = async (
	run: RunParams,
	state: PoolState,
): Promise<Error | undefined> => {
	if (state.stop !== undefined) {
		return state.stop;
	}
	if (run.signal.aborted) {
		return new EvaluationError(EvaluationErrorCode.executionLeftOut, {
			detail: { error: "error.execution.client.stopped" },
		});
	}
	const cost = await costOfRun(run.directory);
	return cost >= run.evaluation.cost_limit_usd
		? new EvaluationError(EvaluationErrorCode.limitCost, {
				detail: { cost, limit: run.evaluation.cost_limit_usd },
			})
		: undefined;
};

const runPool = async (
	prepared: Prepared,
	params: PoolParams,
): Promise<void> => {
	const { run, state } = params;
	const queue = jobListOf(run.evaluation);
	const runningSet = new Set<Promise<void>>();
	while (queue.length > 0 || runningSet.size > 0) {
		const isFull =
			runningSet.size >= run.evaluation.concurrency || queue.length === 0;
		if (isFull) {
			await Promise.race(runningSet);
			continue;
		}
		state.stop = await stopOf(run, state);
		if (state.stop !== undefined) {
			break;
		}
		const job = queue.shift() as SlotJob;
		const directory = slotDirectoryOf(prepared, { job, state });
		const running: Promise<void> = runSlot({ job, directory, prepared, run })
			.then((graded) => settle(state, { job, grade: graded, queue }))
			.catch((error: unknown) => {
				state.stop ??=
					error instanceof Error ? error : new Error(String(error));
			})
			.finally(() => runningSet.delete(running));
		runningSet.add(running);
	}
	await Promise.all(runningSet);
};

const refusedOf = (error: unknown): undefined => {
	const isRefused =
		error instanceof ScenarioError &&
		error.code === ScenarioErrorCode.admissionRefused;
	if (!isRefused) {
		throw error;
	}
	return undefined;
};

const preparedOf = async (
	path: string,
	run: RunParams,
): Promise<Prepared | undefined> => {
	try {
		return await prepare({
			scenario: path,
			directory: run.directory,
			pin: run.pin,
		});
	} catch (error) {
		return refusedOf(error);
	}
};

export const runEvaluation = async (params: RunParams): Promise<void> => {
	const run = z.parse(z.custom<RunParams>(), params);
	const state: PoolState = {
		leftOutInRow: 0,
		stop: undefined,
		numberByVariant: new Map(),
	};
	for (const path of run.pathList) {
		const prepared = await preparedOf(path, run);
		if (prepared === undefined) {
			continue;
		}
		state.numberByVariant = new Map();
		await runPool(prepared, { run, state });
		if (state.stop !== undefined) {
			throw state.stop;
		}
		await removeImageList(prepared.removalList);
	}
};

export const scenarioNameOf = (path: string): string => basename(path);
