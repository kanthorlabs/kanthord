import type { TaskResult } from "@kanthord/contracts/src/v1/directory.ts";
import type { Execution } from "@kanthord/contracts/src/v1/execution.ts";
import { newId } from "@kanthord/contracts/src/v1/id.ts";
import {
	type Giver,
	type GiverMessage,
	MessageInput,
	MissionError,
	MissionErrorCode,
	PauseInput,
} from "@kanthord/contracts/src/v1/mission.ts";
import { redactSecret } from "@kanthord/contracts/src/v1/secret.ts";
import { Mover, moveStatus } from "@kanthord/contracts/src/v1/status.ts";
import {
	MESSAGE_TEXT_LIMIT_BYTE,
	MESSAGE_WAIT_LIMIT,
	type Message,
	MessageText,
	type TaskRuntime,
	TaskStatus,
} from "@kanthord/contracts/src/v1/task.ts";
import { z } from "zod";
import {
	dataOf,
	FileRoot,
	lastExecutionKindOf,
	lastOf,
} from "./mission-root.ts";

const FileGiverParams = z.object({
	root: z.string(),
});
export type FileGiverParams = z.infer<typeof FileGiverParams>;

const textOf = (text: string): string => {
	const parsed = MessageText.safeParse(redactSecret(text));
	if (!parsed.success) {
		throw new MissionError(MissionErrorCode.messageTooLarge, {
			detail: { limit: MESSAGE_TEXT_LIMIT_BYTE },
		});
	}
	return parsed.data;
};

const requireTask = async (
	root: FileRoot,
	taskId: string,
): Promise<TaskResult> => {
	const result = await root.resultOf(taskId);
	if (result === undefined) {
		throw new MissionError(MissionErrorCode.taskUnknown, {
			detail: { task: taskId },
		});
	}
	return result;
};

const runningExecutionOf = (result: TaskResult): Execution => {
	const last = lastOf(result);
	if (last === undefined || last.execution.ended_at !== undefined) {
		throw new MissionError(MissionErrorCode.executionMissing, {
			detail: { task: result.taskId },
		});
	}
	return last.execution;
};

class FileGiverMessage implements GiverMessage {
	readonly #root: FileRoot;

	constructor(root: FileRoot) {
		this.#root = z.parse(z.instanceof(FileRoot), root);
	}

	async add(value: MessageInput): Promise<Message> {
		const input = dataOf(z.safeParse(MessageInput, value));
		const text = textOf(input.text);
		await requireTask(this.#root, input.taskId);
		const lock = await this.#root.lock(input.taskId);
		return this.#root.held(lock, this.#addLocked(input, text));
	}

	async #addLocked(input: MessageInput, text: string): Promise<Message> {
		const result = await requireTask(this.#root, input.taskId);
		if (result.status !== TaskStatus.executing) {
			throw new MissionError(MissionErrorCode.taskNotExecuting, {
				detail: { task: input.taskId, status: result.status },
			});
		}
		const execution = runningExecutionOf(result);
		if (result.runtime.message.length >= MESSAGE_WAIT_LIMIT) {
			throw new MissionError(MissionErrorCode.messageTooMany, {
				detail: { limit: MESSAGE_WAIT_LIMIT },
			});
		}
		const message: Message = {
			id: newId("message"),
			execution_id: execution.id,
			text,
			created_at: Math.max(Date.now(), execution.started_at),
		};
		await this.#root.writeRuntime(result.taskId, {
			...result.runtime,
			message: [...result.runtime.message, message],
		});
		return message;
	}
}

export class FileGiver implements Giver {
	readonly #root: FileRoot;
	readonly message: GiverMessage;

	constructor(params: FileGiverParams) {
		this.#root = new FileRoot({
			path: z.parse(FileGiverParams, params).root,
			isLeftReported: false,
		});
		this.message = new FileGiverMessage(this.#root);
	}

	async pause(value: PauseInput): Promise<TaskRuntime> {
		const input = dataOf(z.safeParse(PauseInput, value));
		await this.#requireTask(input.taskId);
		const lock = await this.#root.lock(input.taskId);
		return this.#root.held(lock, this.#pauseLocked(input));
	}

	async #pauseLocked(input: PauseInput): Promise<TaskRuntime> {
		const result = await this.#requireTask(input.taskId);
		if (result.status === TaskStatus.paused) {
			return result.runtime;
		}
		const status = moveStatus({
			from: result.status,
			to: TaskStatus.paused,
			lastExecution: lastExecutionKindOf(result),
			mover: Mover.giver,
			task: result.task,
		});
		const runtime: TaskRuntime = { ...result.runtime, status };
		await this.#root.writeRuntime(result.taskId, runtime);
		return runtime;
	}

	#requireTask(taskId: string): Promise<TaskResult> {
		return requireTask(this.#root, taskId);
	}
}
