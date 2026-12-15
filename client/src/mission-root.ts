import { randomUUID } from "node:crypto";
import {
	lstat,
	mkdir,
	readdir,
	readFile,
	rename,
	writeFile,
} from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { Limit } from "@kanthord/contracts/src/parallel.ts";
import { Text } from "@kanthord/contracts/src/text.ts";
import {
	type DirectoryResult,
	readDirectory,
	readDirectoryPart,
	type TaskResult,
} from "@kanthord/contracts/src/v1/directory.ts";
import {
	Execution,
	executionDefinition,
} from "@kanthord/contracts/src/v1/execution.ts";
import {
	type ExecutionPlace,
	executionDirectoryOf,
	recordFile,
	recordFileOf,
	runtimeFileOf,
	taskDirectoryOf,
} from "@kanthord/contracts/src/v1/layout.ts";
import {
	MissionError,
	MissionErrorCode,
} from "@kanthord/contracts/src/v1/mission.ts";
import { readRecord, writeRecord } from "@kanthord/contracts/src/v1/record.ts";
import { writeRuntime } from "@kanthord/contracts/src/v1/runtime.ts";
import { lastExecutionOf } from "@kanthord/contracts/src/v1/status.ts";
import { TaskRuntime } from "@kanthord/contracts/src/v1/task.ts";
import { z } from "zod";
import { type Held, heldOf, requireGiven, TaskLock } from "./lock.ts";
import { report } from "./output.ts";

const FileRootParams = z.object({
	path: Text,
	isLeftReported: z.boolean(),
});
type FileRootParams = z.infer<typeof FileRootParams>;

const Work = z.instanceof(Promise);

const RecordWrite = z.object({
	directory: z.string(),
	text: z.string(),
});
type RecordWrite = z.infer<typeof RecordWrite>;

export const nameListOf = async (directory: string): Promise<string[]> => {
	try {
		return await readdir(z.parse(Text, directory));
	} catch {
		return [];
	}
};

const isPresent = async (path: string): Promise<boolean> => {
	try {
		return (await lstat(path)).isDirectory();
	} catch {
		return false;
	}
};

const readExecutionAt = async (
	path: string,
): Promise<Execution | undefined> => {
	try {
		return readRecord(executionDefinition, await readFile(path, "utf8"));
	} catch {
		return undefined;
	}
};

export const placeOf = (value: Execution): ExecutionPlace => {
	const execution = z.parse(Execution, value);
	return { taskId: execution.task_id, executionId: execution.id };
};

const Parsed = z.looseObject({ success: z.boolean() });

export const dataOf = <Value>(parsed: z.ZodSafeParseResult<Value>): Value => {
	z.parse(Parsed, parsed);
	if (!parsed.success) {
		throw new MissionError(MissionErrorCode.inputInvalid, {
			detail: { path: parsed.error.issues[0]?.path.map(String) ?? [] },
		});
	}
	return parsed.data;
};

const Result = z.custom<TaskResult>(
	(value) =>
		typeof value === "object" &&
		value !== null &&
		Array.isArray(Reflect.get(value, "executionOutcomeList")),
);

export const lastOf = (result: TaskResult) =>
	z.parse(Result, result).executionOutcomeList.at(-1);

export const lastExecutionKindOf = (result: TaskResult) =>
	lastExecutionOf(
		z.parse(Result, result).executionOutcomeList.map((item) => item.outcome),
	);

const replaceFile = async (path: string, text: string): Promise<void> => {
	const draft = join(dirname(path), `.${randomUUID()}`);
	await writeFile(draft, text);
	await rename(draft, path);
};

export const taskNotHeldOf = (taskId: string): MissionError =>
	new MissionError(MissionErrorCode.taskNotHeld, {
		detail: { task: z.parse(Text, taskId) },
	});

const reportedOf = <Result>(held: Held<Result>): Result => {
	if (held.left !== undefined) {
		report(held.left);
	}
	return held.result;
};

export class FileRoot {
	readonly path: string;
	readonly #isLeftReported: boolean;
	readonly #taskIdByExecutionId = new Map<string, string>();

	constructor(value: FileRootParams) {
		const params = z.parse(FileRootParams, value);
		this.path = params.path;
		this.#isLeftReported = params.isLeftReported;
	}

	readWhole(): Promise<DirectoryResult> {
		return readDirectory(this.path);
	}

	async readTask(taskId: string): Promise<DirectoryResult> {
		return readDirectoryPart(this.path, [z.parse(Text, taskId)]);
	}

	async resultOf(id: string): Promise<TaskResult | undefined> {
		const taskId = z.parse(Text, id);
		return (await this.readTask(taskId)).taskResultList.find(
			(item) => item.taskId === taskId,
		);
	}

	async writeRuntime(taskId: string, runtime: TaskRuntime): Promise<void> {
		const file = runtimeFileOf(z.parse(Text, taskId));
		z.parse(TaskRuntime, runtime);
		return replaceFile(join(this.path, file), writeRuntime(runtime));
	}

	async writeExecution(execution: Execution): Promise<void> {
		z.parse(Execution, execution);
		return replaceFile(
			join(this.path, recordFileOf(executionDirectoryOf(placeOf(execution)))),
			writeRecord(executionDefinition, execution),
		);
	}

	remember(execution: Execution): void {
		z.parse(Execution, execution);
		this.#taskIdByExecutionId.set(execution.id, execution.task_id);
	}

	async executionOf(id: string): Promise<Execution | undefined> {
		const executionId = z.parse(Text, id);
		const taskId = await this.#taskIdOf(executionId);
		if (taskId === undefined) {
			return undefined;
		}
		const execution = await readExecutionAt(
			join(
				this.path,
				recordFileOf(executionDirectoryOf({ taskId, executionId })),
			),
		);
		if (execution?.task_id !== taskId) {
			return undefined;
		}
		this.remember(execution);
		return execution;
	}

	async knownOf(id: string): Promise<Execution> {
		const executionId = z.parse(Text, id);
		const execution = await this.executionOf(executionId);
		if (execution === undefined) {
			throw new MissionError(MissionErrorCode.executionUnknown, {
				detail: { execution: executionId },
			});
		}
		return execution;
	}

	async runningOf(id: string): Promise<Execution> {
		const executionId = z.parse(Text, id);
		const execution = await this.executionOf(executionId);
		if (execution === undefined || execution.ended_at !== undefined) {
			throw new MissionError(MissionErrorCode.executionUnknown, {
				detail: { execution: executionId },
			});
		}
		return execution;
	}

	async requireResult(id: string): Promise<TaskResult> {
		const taskId = z.parse(Text, id);
		const result = await this.resultOf(taskId);
		if (result === undefined) {
			throw taskNotHeldOf(taskId);
		}
		return result;
	}

	async #taskIdOf(executionId: string): Promise<string | undefined> {
		const known = this.#taskIdByExecutionId.get(executionId);
		if (known !== undefined) {
			return known;
		}
		const taskIdList = (await nameListOf(join(this.path, "task"))).filter(
			(name) => name.startsWith("task_"),
		);
		const limit = new Limit();
		const foundList = await Promise.all(
			taskIdList.map(async (taskId) => {
				using _slot = await limit.take();
				return await isPresent(
					join(this.path, executionDirectoryOf({ taskId, executionId })),
				);
			}),
		);
		return taskIdList.find((_taskId, position) => foundList[position]);
	}

	async writeNew(value: RecordWrite): Promise<void> {
		const write = z.parse(RecordWrite, value);
		const target = join(this.path, write.directory);
		const draft = join(dirname(target), `.${basename(target)}`);
		await mkdir(draft, { recursive: true });
		await writeFile(join(draft, recordFile), write.text);
		await rename(draft, target);
	}

	async lock(taskId: string): Promise<TaskLock> {
		const directory = taskDirectoryOf(z.parse(Text, taskId));
		const lock = new TaskLock(join(this.path, directory));
		await lock.take();
		return lock;
	}

	async held<Result>(lock: TaskLock, work: Promise<Result>): Promise<Result> {
		z.parse(Work, work);
		const held = await heldOf(work, z.parse(z.instanceof(TaskLock), lock));
		return this.#isLeftReported ? reportedOf(held) : requireGiven(held);
	}
}
