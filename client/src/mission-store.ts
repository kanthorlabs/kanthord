import type { KanthordError } from "@kanthord/contracts/src/error.ts";
import { toLine } from "@kanthord/contracts/src/text.ts";
import type { TaskResult } from "@kanthord/contracts/src/v1/directory.ts";
import {
	type Execution,
	executionDefinition,
	type Measurement,
} from "@kanthord/contracts/src/v1/execution.ts";
import { newId } from "@kanthord/contracts/src/v1/id.ts";
import { matchSelector, Selector } from "@kanthord/contracts/src/v1/label.ts";
import { executionDirectoryOf } from "@kanthord/contracts/src/v1/layout.ts";
import {
	CloseInput,
	type Heartbeat,
	HeartbeatInput,
	MissionError,
	MissionErrorCode,
	OpenInput,
	ReleaseInput,
} from "@kanthord/contracts/src/v1/mission.ts";
import type { Outcome } from "@kanthord/contracts/src/v1/outcome.ts";
import { writeRecord } from "@kanthord/contracts/src/v1/record.ts";
import { redactSecret } from "@kanthord/contracts/src/v1/secret.ts";
import { Mover, moveStatus } from "@kanthord/contracts/src/v1/status.ts";
import {
	type Message,
	type Task,
	type TaskRuntime,
	TaskStatus,
} from "@kanthord/contracts/src/v1/task.ts";
import { z } from "zod";
import { LEASE_LIMIT_SECOND } from "./constant.ts";
import {
	eventPathOf,
	measurementOf,
	roundedMeasurementOf,
} from "./measurement.ts";
import { FileEvidence } from "./mission-evidence.ts";
import {
	dataOf,
	FileRoot,
	lastExecutionKindOf,
	lastOf,
	placeOf,
	taskNotHeldOf,
} from "./mission-root.ts";
import {
	isOfExecution,
	judgeErrorOf,
	leftErrorOf,
	withoutMessageOf,
} from "./mission-rule.ts";
import { redactDetail } from "./redact.ts";

export const Variant = OpenInput.omit({ taskId: true });
export type Variant = z.infer<typeof Variant>;

export interface EndedExecution {
	taskId: string;
	executionId: string;
	outcome: Outcome;
}

interface Lease {
	worker_id?: string;
	visible_at?: number;
}

interface MoveParams {
	result: TaskResult;
	to: TaskStatus;
	lease: Lease;
}

interface EndParams {
	execution: Execution;
	error: KanthordError | undefined;
	now: number;
	measurement?: Measurement;
}

const lineFeed = "\n";

const errorTextOf = (error: KanthordError | undefined): string | null => {
	if (error === undefined) {
		return null;
	}
	const code = redactSecret(error.code);
	return Object.keys(error.detail).length === 0
		? code
		: `${code}${lineFeed}${toLine(JSON.stringify(redactDetail(error.detail)))}`;
};

const millisecondPerSecond = 1000;
const leaseLimitMs = LEASE_LIMIT_SECOND * millisecondPerSecond;
const noLease: Lease = {};

const isSameRuntime = (runtime: TaskRuntime, other: TaskRuntime): boolean =>
	runtime.status === other.status &&
	runtime.worker_id === other.worker_id &&
	runtime.visible_at === other.visible_at &&
	JSON.stringify(runtime.message) === JSON.stringify(other.message);

const FileStoreParams = z.object({
	root: z.instanceof(FileRoot),
	evidence: z.instanceof(FileEvidence),
	workerId: z.string(),
	directory: z.string(),
});
export type FileStoreParams = z.infer<typeof FileStoreParams>;

export class FileStore {
	readonly #root: FileRoot;
	readonly #evidence: FileEvidence;
	readonly #workerId: string;
	readonly #directory: string;

	constructor(params: FileStoreParams) {
		z.parse(FileStoreParams, params);
		this.#root = params.root;
		this.#evidence = params.evidence;
		this.#workerId = params.workerId;
		this.#directory = params.directory;
	}

	async acquire(value: Selector): Promise<Task | undefined> {
		const selector = dataOf(z.safeParse(Selector, value));
		const candidateList = (await this.#root.readWhole()).taskResultList
			.filter(
				(result) =>
					result.status === TaskStatus.available &&
					matchSelector(selector, result.task.label ?? {}),
			)
			.map((result) => result.taskId)
			.sort();
		for (const taskId of candidateList) {
			const task = await this.#takeTask(taskId);
			if (task !== undefined) {
				return task;
			}
		}
		return undefined;
	}

	async release(value: ReleaseInput): Promise<Outcome> {
		const input = dataOf(z.safeParse(ReleaseInput, value));
		const lock = await this.#root.lock(input.taskId);
		return this.#root.held(lock, this.#releaseLocked(input));
	}

	async #releaseLocked(input: ReleaseInput): Promise<Outcome> {
		const result = await this.#heldOf(input.taskId);
		const last = lastOf(result);
		if (last === undefined || last.execution.worker_id !== this.#workerId) {
			throw taskNotHeldOf(input.taskId);
		}
		if (last.outcome === undefined) {
			throw new MissionError(MissionErrorCode.executionRunning, {
				detail: { execution: last.executionId },
			});
		}
		await this.#move({
			result,
			to: this.#releaseStatusOf(result, last.outcome),
			lease: noLease,
		});
		return last.outcome;
	}

	#releaseStatusOf(result: TaskResult, outcome: Outcome): TaskStatus {
		if (result.status === TaskStatus.executing) {
			return outcome;
		}
		return result.status === TaskStatus.paused &&
			outcome === TaskStatus.completed
			? TaskStatus.completed
			: result.status;
	}

	async #take(execution: Execution, runtime: TaskRuntime): Promise<Message[]> {
		const takenList = runtime.message.filter((message) =>
			isOfExecution(message, execution),
		);
		if (runtime.status !== TaskStatus.executing || takenList.length === 0) {
			return [];
		}
		await this.#root.writeRuntime(
			execution.task_id,
			withoutMessageOf(runtime, execution),
		);
		return takenList;
	}

	async #takeTask(taskId: string): Promise<Task | undefined> {
		const lock = await this.#root.lock(taskId);
		return this.#root.held(lock, this.#takeTaskLocked(taskId));
	}

	async #takeTaskLocked(taskId: string): Promise<Task | undefined> {
		const result = await this.#root.requireResult(taskId);
		if (result.status !== TaskStatus.available) {
			return undefined;
		}
		await this.#move({
			result,
			to: TaskStatus.executing,
			lease: {
				worker_id: this.#workerId,
				visible_at: Date.now() + leaseLimitMs,
			},
		});
		return result.task;
	}

	async open(value: OpenInput): Promise<Execution> {
		const input = dataOf(z.safeParse(OpenInput, value));
		const lock = await this.#root.lock(input.taskId);
		return this.#root.held(lock, this.#openLocked(input));
	}

	async #openLocked(input: OpenInput): Promise<Execution> {
		const result = await this.#root.requireResult(input.taskId);
		if (result.status !== TaskStatus.executing) {
			throw new MissionError(MissionErrorCode.taskNotExecuting, {
				detail: { task: input.taskId, status: result.status },
			});
		}
		this.#requireHolder(result);
		const last = lastOf(result);
		if (last !== undefined && last.outcome === undefined) {
			throw new MissionError(MissionErrorCode.executionRunning, {
				detail: { execution: last.executionId },
			});
		}
		const execution = this.#newExecution(result, input);
		await this.#root.writeNew({
			directory: executionDirectoryOf(placeOf(execution)),
			text: writeRecord(executionDefinition, execution),
		});
		this.#root.remember(execution);
		return execution;
	}

	async close(value: CloseInput): Promise<Execution> {
		const input = dataOf(z.safeParse(CloseInput, value));
		const execution = await this.#root.runningOf(input.executionId);
		const lock = await this.#root.lock(execution.task_id);
		return this.#root.held(lock, this.#closeLocked(input));
	}

	async #closeLocked(input: CloseInput): Promise<Execution> {
		const current = await this.#root.runningOf(input.executionId);
		const runtime = (await this.#root.requireResult(current.task_id)).runtime;
		const isWaiting = runtime.message.some((message) =>
			isOfExecution(message, current),
		);
		if (isWaiting && input.error === undefined) {
			throw new MissionError(MissionErrorCode.messageWaiting, {
				detail: { execution: current.id },
			});
		}
		const ended = await this.#endedOf({
			execution: await this.#evidence.leaveUndelivered({
				execution: current,
				runtime,
			}),
			error: input.error,
			now: Date.now(),
			measurement: input.measurement,
		});
		await this.#root.writeExecution(ended);
		return ended;
	}

	async heartbeat(value: HeartbeatInput): Promise<Heartbeat> {
		const input = dataOf(z.safeParse(HeartbeatInput, value));
		const execution = await this.#root.knownOf(input.executionId);
		const lock = await this.#root.lock(execution.task_id);
		return this.#root.held(lock, this.#heartbeatLocked(input));
	}

	async #heartbeatLocked(input: HeartbeatInput): Promise<Heartbeat> {
		const current = await this.#root.knownOf(input.executionId);
		if (current.worker_id !== this.#workerId) {
			throw taskNotHeldOf(current.task_id);
		}
		const runtime = (await this.#root.requireResult(current.task_id)).runtime;
		if (current.ended_at !== undefined) {
			return {
				execution: current,
				status: runtime.status,
				message: [],
				visible_at: runtime.visible_at,
			};
		}
		const now = Date.now();
		const error = judgeErrorOf({ execution: current, runtime, now });
		if (error !== undefined) {
			return this.#judge({ execution: current, error, now });
		}
		const message = await this.#take(current, runtime);
		const beaten: Execution = {
			...current,
			heartbeat_at: Math.max(now, current.started_at),
		};
		await this.#root.writeExecution(beaten);
		return {
			execution: beaten,
			status: runtime.status,
			message,
			visible_at: runtime.visible_at,
		};
	}

	async endLeft(value: Variant): Promise<EndedExecution[]> {
		const variant = z.parse(Variant, value);
		const taskIdList = (await this.#root.readWhole()).taskResultList
			.filter((result) => result.runtime.worker_id === this.#workerId)
			.map((result) => result.taskId)
			.sort();
		const endedList: EndedExecution[] = [];
		for (const taskId of taskIdList) {
			const lock = await this.#root.lock(taskId);
			endedList.push(
				...(await this.#root.held(lock, this.#endLeftOf(taskId, variant))),
			);
		}
		return endedList;
	}

	async #endLeftOf(
		taskId: string,
		variant: Variant,
	): Promise<EndedExecution[]> {
		const result = await this.#root.requireResult(taskId);
		if (result.runtime.worker_id !== this.#workerId) {
			return [];
		}
		const last = lastOf(result);
		const now = Date.now();
		if (last !== undefined && last.outcome === undefined) {
			const error = leftErrorOf({
				execution: last.execution,
				runtime: result.runtime,
				now,
			});
			const heartbeat = await this.#judge({
				execution: last.execution,
				error,
				now,
				measurement: await measurementOf(
					eventPathOf(this.#directory, last.execution.id),
				),
			});
			return [this.#endedExecutionOf(heartbeat.execution)];
		}
		if (last?.outcome === TaskStatus.completed) {
			await this.#move({
				result,
				to: this.#releaseStatusOf(result, last.outcome),
				lease: noLease,
			});
			return [];
		}
		if (result.status !== TaskStatus.executing) {
			await this.#move({ result, to: result.status, lease: noLease });
			return [];
		}
		const opened = this.#newExecution(result, variant);
		const ended = await this.#endedOf({
			execution: opened,
			error: leftErrorOf({ execution: opened, runtime: result.runtime, now }),
			now,
		});
		await this.#root.writeNew({
			directory: executionDirectoryOf(placeOf(ended)),
			text: writeRecord(executionDefinition, ended),
		});
		await this.#move({
			result: await this.#root.requireResult(taskId),
			to: TaskStatus.blocked,
			lease: noLease,
		});
		return [this.#endedExecutionOf(ended)];
	}

	#endedExecutionOf(execution: Execution): EndedExecution {
		return {
			taskId: execution.task_id,
			executionId: execution.id,
			outcome: TaskStatus.blocked,
		};
	}

	async #judge(params: EndParams): Promise<Heartbeat> {
		const runtime = (await this.#root.requireResult(params.execution.task_id))
			.runtime;
		const ended = await this.#endedOf({
			...params,
			execution: await this.#evidence.leaveUndelivered({
				execution: params.execution,
				runtime,
			}),
		});
		await this.#root.writeExecution(ended);
		const result = await this.#root.requireResult(ended.task_id);
		const status = await this.#move({
			result,
			to: this.#releaseStatusOf(result, TaskStatus.blocked),
			lease: noLease,
		});
		return { execution: ended, status, message: [], visible_at: undefined };
	}

	#newExecution(result: TaskResult, variant: Variant): Execution {
		const last = lastOf(result);
		return {
			id: newId("execution"),
			task_id: result.taskId,
			worker_id: this.#workerId,
			platform: variant.platform,
			model: variant.model,
			revision: variant.revision,
			started_at: Math.max(Date.now(), last?.execution.ended_at ?? 0),
			evidence: [],
			error: null,
		};
	}

	async #endedOf(params: EndParams): Promise<Execution> {
		const execution = params.execution;
		const evidenceIdList = (
			await this.#root.readTask(execution.task_id)
		).evidenceList
			.filter((evidence) => evidence.execution_id === execution.id)
			.map((evidence) => evidence.id)
			.sort();
		return {
			...execution,
			ended_at: Math.max(
				params.now,
				execution.started_at,
				execution.heartbeat_at ?? 0,
			),
			evidence: evidenceIdList,
			measurement: roundedMeasurementOf(params.measurement),
			error: errorTextOf(params.error),
		};
	}

	async #move(params: MoveParams): Promise<TaskStatus> {
		const result = params.result;
		const status =
			params.to === result.status
				? result.status
				: moveStatus({
						from: result.status,
						to: params.to,
						lastExecution: lastExecutionKindOf(result),
						mover: Mover.worker,
						task: result.task,
					});
		const runtime: TaskRuntime = {
			status,
			...params.lease,
			message: result.runtime.message,
		};
		if (!isSameRuntime(runtime, result.runtime)) {
			await this.#root.writeRuntime(result.taskId, runtime);
		}
		return status;
	}

	#requireHolder(result: TaskResult): void {
		if (result.runtime.worker_id !== this.#workerId) {
			throw taskNotHeldOf(result.taskId);
		}
	}

	async #heldOf(taskId: string): Promise<TaskResult> {
		const result = await this.#root.requireResult(taskId);
		this.#requireHolder(result);
		return result;
	}
}
