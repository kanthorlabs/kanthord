import { readdir, readFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { ClientErrorCode } from "@kanthord/contracts/src/v1/client.ts";
import { readRecord } from "@kanthord/contracts/src/v1/record.ts";
import { z } from "zod";
import {
	type Arm,
	ArmFormatKind,
	type Evaluation,
	EvaluationError,
	EvaluationErrorCode,
	Grade,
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
	queue: SlotJob[];
}

interface FoundParams {
	prepared: Prepared;
	state: PoolState;
	run: RunParams;
}

interface PoolState {
	leftOutInRow: number;
	stop: Error | undefined;
	numberByVariant: Map<string, number>;
}

const recordFile = "task.md";
const gradeFile = "grade.json";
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

const variantDirectoryOf = (output: string, job: SlotJob): string =>
	join(output, job.arm.name, modelDirectoryOf(job.model));

const slotDirectoryOf = (prepared: Prepared, params: PlaceParams): string => {
	const key = variantKeyOf(params.job);
	const number = (params.state.numberByVariant.get(key) ?? 0) + 1;
	params.state.numberByVariant.set(key, number);
	return join(variantDirectoryOf(prepared.output, params.job), String(number));
};

const variantListOf = (evaluation: Evaluation): SlotJob[] =>
	evaluation.arm.flatMap((arm) =>
		evaluation.model.map((model) => ({ arm, model })),
	);

const jobListOf = (evaluation: Evaluation): SlotJob[] =>
	Array.from({ length: evaluation.repetition }, () =>
		variantListOf(evaluation),
	).flat();

const numberListIn = async (directory: string): Promise<number[]> =>
	(await readdir(directory).catch(() => []))
		.filter((name) => String(Number.parseInt(name, 10)) === name)
		.map(Number)
		.filter((number) => number > 0)
		.sort((left, right) => left - right);

export const gradeFileIn = async (
	directory: string,
): Promise<Grade | undefined> => {
	const text = await readFile(
		join(z.parse(z.string(), directory), gradeFile),
		"utf8",
	).catch(() => undefined);
	return text === undefined ? undefined : Grade.parse(JSON.parse(text));
};

const isCounted = (found: Grade | undefined): boolean =>
	found !== undefined && found.result !== GradeResult.leftOut;

const countedOf = async (directory: string): Promise<number> => {
	let counted = 0;
	for (const number of await numberListIn(directory)) {
		counted += isCounted(await gradeFileIn(join(directory, String(number))))
			? 1
			: 0;
	}
	return counted;
};

const isScenarioCounted = async (
	output: string,
	evaluation: Evaluation,
): Promise<boolean> => {
	for (const job of variantListOf(evaluation)) {
		const counted = await countedOf(variantDirectoryOf(output, job));
		if (counted < evaluation.repetition) {
			return false;
		}
	}
	return true;
};

const startedIn = async (directory: string): Promise<Started | undefined> => {
	const executionList = await executionListOf(directory);
	const execution =
		executionList.find((item) => item.ended_at !== undefined) ??
		executionList[0];
	return execution === undefined
		? undefined
		: { taskId: execution.task_id, executionId: execution.id };
};

const gradeFound = async (
	job: SlotJob,
	params: FoundParams,
): Promise<number> => {
	const directory = variantDirectoryOf(params.prepared.output, job);
	const numberList = await numberListIn(directory);
	for (const number of numberList) {
		const slot = join(directory, String(number));
		const isGraded = (await gradeFileIn(slot)) !== undefined;
		if (isGraded) {
			continue;
		}
		const graded = await gradeSlot(slot, {
			prepared: params.prepared,
			started: await startedIn(slot),
		});
		settle(params.state, { job, grade: graded, queue: [] });
		if (params.state.stop !== undefined) {
			throw params.state.stop;
		}
	}
	params.state.numberByVariant.set(variantKeyOf(job), numberList.at(-1) ?? 0);
	return countedOf(directory);
};

const openQueueOf = async (params: FoundParams): Promise<SlotJob[]> => {
	const countedByKey = new Map<string, number>();
	for (const job of variantListOf(params.run.evaluation)) {
		countedByKey.set(variantKeyOf(job), await gradeFound(job, params));
	}
	return jobListOf(params.run.evaluation).filter((job) => {
		const key = variantKeyOf(job);
		const counted = countedByKey.get(key) ?? 0;
		countedByKey.set(key, counted - 1);
		return counted <= 0;
	});
};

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

const stopOf = async (run: RunParams): Promise<Error | undefined> => {
	if (run.signal.aborted) {
		return new EvaluationError(EvaluationErrorCode.executionLeftOut, {
			detail: { error: ClientErrorCode.clientStopped },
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
	const { run, state, queue } = params;
	const runningSet = new Set<Promise<void>>();
	while (queue.length > 0 || runningSet.size > 0) {
		const isFull =
			runningSet.size >= run.evaluation.concurrency || queue.length === 0;
		if (isFull) {
			await Promise.race(runningSet);
			continue;
		}
		const found = state.stop ?? (await stopOf(run));
		state.stop ??= found;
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
		const output = join(run.directory, basename(path));
		if (await isScenarioCounted(output, run.evaluation)) {
			continue;
		}
		const prepared = await preparedOf(path, run);
		if (prepared === undefined) {
			continue;
		}
		state.numberByVariant = new Map();
		const queue = await openQueueOf({ prepared, state, run });
		await runPool(prepared, { run, state, queue });
		if (state.stop !== undefined) {
			throw state.stop;
		}
		await removeImageList(prepared.removalList);
	}
};
