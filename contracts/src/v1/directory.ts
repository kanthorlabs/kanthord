import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { type KanthordError, throwAny } from "../error.ts";
import { Limit } from "../parallel.ts";
import { Text } from "../text.ts";
import { readExecution, type TaskParams } from "./directory-execution.ts";
import {
	childNameListOf,
	isDirectory,
	kindOf,
	type LayoutParams,
	type Place,
	readFileOf,
	readRecordDirectory,
	readRecordFile,
	recordNameListOf,
} from "./directory-layout.ts";
import {
	DirectoryLayoutError,
	RecordLinkError,
	RecordValueError,
} from "./error.ts";
import type { Evidence } from "./evidence.ts";
import type { Execution } from "./execution.ts";
import { idOf } from "./id.ts";
import {
	recordFileOf,
	runtimeFile,
	runtimeFileOf,
	taskDirectoryOf,
} from "./layout.ts";
import { type Outcome, outcomeOf } from "./outcome.ts";
import { readRuntime } from "./runtime.ts";
import { isReachable, isReady, lastExecutionOf } from "./status.ts";
import {
	emptyColumnListOf,
	leaseStatusList,
	type Message,
	type Task,
	type TaskRuntime,
	TaskStatus,
	taskDefinition,
} from "./task.ts";

export interface ExecutionOutcome {
	executionId: string;
	execution: Execution;
	outcome: Outcome | undefined;
}

export interface TaskResult {
	taskId: string;
	task: Task;
	status: TaskStatus;
	runtime: TaskRuntime;
	executionOutcomeList: ExecutionOutcome[];
}

export interface DirectoryResult {
	taskResultList: TaskResult[];
	evidenceList: Evidence[];
}

interface TaskRead {
	id: string;
	task: Task | undefined;
	runtime: TaskRuntime | undefined;
	executionList: Execution[];
	evidenceList: Evidence[];
	errorList: KanthordError[];
}

const invalidCode = "error.directory.record.invalid";

const readRootNameList = async (root: string): Promise<string[]> => {
	try {
		return await readdir(root);
	} catch {
		return [];
	}
};

const emptySectionErrorListOf = (
	task: Task | undefined,
	runtime: TaskRuntime | undefined,
): KanthordError[] => {
	if (
		task === undefined ||
		runtime === undefined ||
		isReady(runtime.status, task)
	) {
		return [];
	}
	return emptyColumnListOf(task).map(
		(column) =>
			new RecordValueError(`error.task.${column}.empty`, {
				detail: { file: recordFileOf(taskDirectoryOf(task.id)), path: column },
			}),
	);
};

const orderErrorListOf = (
	execution: Execution,
	previous: Execution | undefined,
	params: TaskParams,
): KanthordError[] => {
	if (previous === undefined) {
		return [];
	}
	if (previous.ended_at === undefined) {
		return [
			new DirectoryLayoutError("error.directory.execution.running_not_last", {
				detail: { file: executionFileOf(previous, params) },
			}),
		];
	}
	return execution.started_at < previous.ended_at
		? [
				new RecordLinkError("error.execution.started_at.before_previous_end", {
					detail: { file: executionFileOf(execution, params) },
				}),
			]
		: [];
};

const executionFileOf = (execution: Execution, params: TaskParams): string =>
	recordFileOf(`${params.directory.path}/execution/${execution.id}`);

const taskOrderErrorListOf = (params: TaskParams): KanthordError[] => {
	const runningList = params.executionList.filter(
		(execution) => execution.ended_at === undefined,
	);
	const countErrorList =
		runningList.length > 1
			? [
					new DirectoryLayoutError(
						"error.directory.execution.multiple_running",
						{
							detail: {
								file: params.directory.path,
								count: runningList.length,
							},
						},
					),
				]
			: [];
	return [
		...countErrorList,
		...params.executionList.flatMap((execution, position) =>
			orderErrorListOf(execution, params.executionList[position - 1], params),
		),
	];
};

const holderErrorListOf = (
	execution: Execution,
	params: TaskParams,
): KanthordError[] => {
	const runtime = params.runtime;
	const isHeld =
		execution.ended_at !== undefined ||
		runtime === undefined ||
		!leaseStatusList.includes(runtime.status) ||
		runtime.worker_id === execution.worker_id;
	return isHeld
		? []
		: [
				new RecordLinkError("error.execution.worker_id.not_holder", {
					detail: { file: executionFileOf(execution, params) },
				}),
			];
};

const messageErrorOf = (
	code: string,
	message: Message,
	params: TaskParams,
): KanthordError =>
	new RecordLinkError(`error.task.message.${code}`, {
		detail: { file: runtimeFileOf(params.directory.name), message: message.id },
	});

const messageReasonOf = (
	message: Message,
	executionById: Map<string, Execution>,
): string | undefined => {
	const execution = executionById.get(message.execution_id);
	if (execution === undefined) {
		return "execution_unknown";
	}
	if (execution.ended_at !== undefined) {
		return "execution_ended";
	}
	return message.created_at < execution.started_at
		? "before_started_at"
		: undefined;
};

const messageErrorListOf = (params: TaskParams): KanthordError[] => {
	const messageList = params.runtime?.message ?? [];
	const status = params.runtime?.status ?? TaskStatus.pending;
	const executionById = new Map(
		params.executionList.map((execution) => [execution.id, execution]),
	);
	const idSet = new Set<string>();
	const errorList: KanthordError[] = [];
	for (const message of messageList) {
		if (!leaseStatusList.includes(status)) {
			errorList.push(messageErrorOf("unexpected", message, params));
		}
		if (idSet.has(message.id)) {
			errorList.push(messageErrorOf("duplicated_id", message, params));
		}
		idSet.add(message.id);
		const reason = messageReasonOf(message, executionById);
		if (reason !== undefined) {
			errorList.push(messageErrorOf(reason, message, params));
		}
	}
	return errorList;
};

const emptyTaskReadOf = (id: string, errorList: KanthordError[]): TaskRead => ({
	id,
	task: undefined,
	runtime: undefined,
	executionList: [],
	evidenceList: [],
	errorList,
});

const readTask = async (name: string, root: string): Promise<TaskRead> => {
	const errorList: KanthordError[] = [];
	const params = { root, errorList };
	const directory = await readRecordDirectory(
		{ table: "task", name, parent: "" },
		params,
	);
	if (directory === undefined) {
		return emptyTaskReadOf(name, errorList);
	}
	const task = await readRecordFile(taskDefinition, directory, params);
	const runtime = await readFileOf(
		{
			file: runtimeFileOf(name),
			scope: "runtime",
			isListed: directory.nameList.includes(runtimeFile),
			parse: readRuntime,
		},
		params,
	);
	errorList.push(...emptySectionErrorListOf(task, runtime));
	const taskParams: TaskParams = {
		...params,
		directory,
		task,
		runtime,
		executionList: [],
		evidenceList: [],
	};
	for (const executionName of await childNameListOf(
		directory,
		"execution",
		params,
	)) {
		await readExecution(executionName, taskParams);
	}
	errorList.push(
		...taskOrderErrorListOf(taskParams),
		...taskParams.executionList.flatMap((execution) =>
			holderErrorListOf(execution, taskParams),
		),
		...messageErrorListOf(taskParams),
	);
	return {
		id: name,
		task,
		runtime,
		executionList: taskParams.executionList,
		evidenceList: taskParams.evidenceList,
		errorList,
	};
};

const afterCompletedErrorListOf = (taskResult: TaskResult): KanthordError[] => {
	const executionOutcomeList = taskResult.executionOutcomeList;
	const completedPosition = executionOutcomeList.findIndex(
		(item) => item.outcome === TaskStatus.completed,
	);
	if (completedPosition === -1) {
		return [];
	}
	return executionOutcomeList.slice(completedPosition + 1).map(
		(item) =>
			new DirectoryLayoutError("error.directory.execution.after_completed", {
				detail: {
					file: recordFileOf(
						`${taskDirectoryOf(taskResult.taskId)}/execution/${item.executionId}`,
					),
				},
			}),
	);
};

const statusErrorListOf = (taskResult: TaskResult): KanthordError[] => {
	const lastExecution = lastExecutionOf(
		taskResult.executionOutcomeList.map((item) => item.outcome),
	);
	return isReachable(taskResult.status, lastExecution)
		? []
		: [
				new RecordLinkError("error.task.status.unreachable", {
					detail: {
						file: runtimeFileOf(taskResult.taskId),
						status: taskResult.status,
						last_execution: lastExecution,
					},
				}),
			];
};

const taskResultListOf = (taskRead: TaskRead): TaskResult[] => {
	const { task, runtime } = taskRead;
	if (task === undefined || runtime === undefined) {
		return [];
	}
	const evidenceListByExecutionId = Map.groupBy(
		taskRead.evidenceList,
		(evidence) => evidence.execution_id,
	);
	const executionOutcomeList = taskRead.executionList.map((execution) => ({
		executionId: execution.id,
		execution,
		outcome: outcomeOf({
			task,
			execution,
			evidenceList: evidenceListByExecutionId.get(execution.id) ?? [],
		}),
	}));
	return [
		{
			taskId: task.id,
			task,
			status: runtime.status,
			runtime,
			executionOutcomeList,
		},
	];
};

const resultOf = (
	errorList: KanthordError[],
	taskReadList: TaskRead[],
): DirectoryResult => {
	throwAny(
		[...errorList, ...taskReadList.flatMap((taskRead) => taskRead.errorList)],
		invalidCode,
	);
	const taskResultList = taskReadList.flatMap(taskResultListOf);
	throwAny(
		taskResultList.flatMap((taskResult) => {
			const afterCompletedList = afterCompletedErrorListOf(taskResult);
			return afterCompletedList.length > 0
				? afterCompletedList
				: statusErrorListOf(taskResult);
		}),
		invalidCode,
	);
	return {
		taskResultList,
		evidenceList: taskReadList.flatMap((taskRead) => taskRead.evidenceList),
	};
};

const readTaskList = (
	nameList: string[],
	root: string,
): Promise<TaskRead[]> => {
	const limit = new Limit();
	return Promise.all(
		nameList.map(async (name) => {
			using _slot = await limit.take();
			return await readTask(name, root);
		}),
	);
};

const taskPlace: Place = { file: "task", scope: "task" };

const taskNameListOf = async (params: LayoutParams): Promise<string[]> => {
	const rootNameList = await readRootNameList(params.root);
	const nameList = rootNameList.includes("task")
		? await recordNameListOf(taskPlace, "task", params)
		: undefined;
	const isMissing = nameList?.length === 0 || !rootNameList.includes("task");
	if (isMissing) {
		params.errorList.push(
			new DirectoryLayoutError("error.directory.task.missing", {
				detail: { file: "task" },
			}),
		);
	}
	return nameList ?? [];
};

const taskId = idOf("task");

const isTaskId = (name: string): boolean =>
	taskId.safeParse(name).data === name;

export const readDirectory = async (
	directory: string,
): Promise<DirectoryResult> => {
	const root = z.parse(Text, directory);
	const params = { root, errorList: [] };
	const nameList = await taskNameListOf(params);
	return resultOf(params.errorList, await readTaskList(nameList, root));
};

const TaskIdList = z.array(z.string());

export const readDirectoryPart = async (
	directory: string,
	idList: string[],
): Promise<DirectoryResult> => {
	const root = z.parse(Text, directory);
	const taskIdList = z.parse(TaskIdList, idList);
	const params = { root, errorList: [] };
	const nameList = (await isDirectory(taskPlace, params))
		? [...new Set(taskIdList)].filter(isTaskId).sort()
		: [];
	const limit = new Limit();
	const kindList = await Promise.all(
		nameList.map(async (name) => {
			using _slot = await limit.take();
			return await kindOf(join(root, taskDirectoryOf(name)));
		}),
	);
	return resultOf(
		params.errorList,
		await readTaskList(
			nameList.filter((_name, position) => kindList[position] !== "missing"),
			root,
		),
	);
};
