import { randomUUID } from "node:crypto";
import {
	lstat,
	mkdir,
	readdir,
	readFile,
	rename,
	rm,
	writeFile,
} from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import type { KanthordError } from "@kanthord/contracts/src/error.ts";
import { Limit } from "@kanthord/contracts/src/parallel.ts";
import { Text, toLine } from "@kanthord/contracts/src/text.ts";
import { HEARTBEAT_GRACE_SECOND } from "@kanthord/contracts/src/v1/client.ts";
import {
	type DirectoryResult,
	readDirectory,
	readDirectoryPart,
	type TaskResult,
} from "@kanthord/contracts/src/v1/directory.ts";
import {
	type Evidence,
	evidenceDefinition,
} from "@kanthord/contracts/src/v1/evidence.ts";
import {
	Execution,
	executionDefinition,
} from "@kanthord/contracts/src/v1/execution.ts";
import { newId } from "@kanthord/contracts/src/v1/id.ts";
import { matchSelector, Selector } from "@kanthord/contracts/src/v1/label.ts";
import {
	type ExecutionPlace,
	evidenceDirectoryOf,
	executionDirectoryOf,
	fileDirectoryOf,
	fileLinkOf,
	recordFile,
	recordFileOf,
	runtimeFileOf,
	taskDirectoryOf,
} from "@kanthord/contracts/src/v1/layout.ts";
import {
	CloseInput,
	type EvidenceFile,
	EvidenceInput,
	type Giver,
	type GiverMessage,
	type Heartbeat,
	HeartbeatInput,
	MessageInput,
	type Mission,
	MissionError,
	MissionErrorCode,
	type MissionEvidence,
	type MissionExecution,
	OpenInput,
	PauseInput,
	ReleaseInput,
} from "@kanthord/contracts/src/v1/mission.ts";
import type { Outcome } from "@kanthord/contracts/src/v1/outcome.ts";
import { PlatformKind } from "@kanthord/contracts/src/v1/platform.ts";
import { readRecord, writeRecord } from "@kanthord/contracts/src/v1/record.ts";
import { writeRuntime } from "@kanthord/contracts/src/v1/runtime.ts";
import { redactSecret } from "@kanthord/contracts/src/v1/secret.ts";
import {
	lastExecutionOf,
	Mover,
	moveStatus,
} from "@kanthord/contracts/src/v1/status.ts";
import {
	MESSAGE_TEXT_LIMIT_BYTE,
	MESSAGE_WAIT_LIMIT,
	type Message,
	MessageText,
	type Task,
	TaskRuntime,
	TaskStatus,
} from "@kanthord/contracts/src/v1/task.ts";
import { z } from "zod";
import { LEASE_LIMIT_SECOND } from "./constant.ts";
import { type Held, heldOf, requireGiven, TaskLock } from "./lock.ts";
import { report } from "./output.ts";
import { redactDetail, redactText } from "./redact.ts";

const FileMissionParams = z.object({
	root: z.string(),
	workerId: z.string(),
});
export type FileMissionParams = z.infer<typeof FileMissionParams>;

const FileRootParams = z.object({
	path: Text,
	isLeftReported: z.boolean(),
});
type FileRootParams = z.infer<typeof FileRootParams>;

const FileGiverParams = z.object({
	root: z.string(),
});
export type FileGiverParams = z.infer<typeof FileGiverParams>;

const Work = z.instanceof(Promise);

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

interface JudgeParams {
	execution: Execution;
	runtime: TaskRuntime;
	now: number;
}

interface EndParams {
	execution: Execution;
	error: KanthordError | undefined;
	now: number;
}

const RecordWrite = z.object({
	directory: z.string(),
	text: z.string(),
});
type RecordWrite = z.infer<typeof RecordWrite>;

interface Undelivered {
	execution: Execution;
	runtime: TaskRuntime;
}

const evidenceNameLimit = 200;
const undeliveredEvidenceName = "Undelivered message";
const messageDirectory = "message";
const lineFeed = "\n";
const refusedTargetReasonList = ["EEXIST", "ENOTDIR", "EISDIR", "ENAMETOOLONG"];
const refusedSourceReasonList = [
	"ENOENT",
	"ENOTDIR",
	"EISDIR",
	"EACCES",
	"ELOOP",
	"ENAMETOOLONG",
];
const pathnamePath = ["file", "pathname"];
const sourcePath = ["file", "source"];
const pathnameSeparator = "/";

interface SystemError {
	code: string;
}

const isSystemError = (error: unknown): error is SystemError =>
	error instanceof Error && "code" in error && typeof error.code === "string";

const inputInvalidOf = (path: string[], cause?: unknown): MissionError =>
	new MissionError(MissionErrorCode.inputInvalid, {
		cause,
		detail: { path },
	});

const refusedTargetOf = (error: unknown): unknown =>
	isSystemError(error) && refusedTargetReasonList.includes(error.code)
		? inputInvalidOf(pathnamePath, error)
		: error;

const readSource = async (source: string): Promise<string> => {
	try {
		return await readFile(source, "utf8");
	} catch (error) {
		throw isSystemError(error) && refusedSourceReasonList.includes(error.code)
			? inputInvalidOf(sourcePath, error)
			: error;
	}
};

const removeDirectory = async (
	directory: string | undefined,
): Promise<void> => {
	if (directory !== undefined) {
		await rm(directory, { recursive: true, force: true });
	}
};

const makeParent = async (target: string): Promise<string | undefined> => {
	try {
		return await mkdir(dirname(target), { recursive: true });
	} catch (error) {
		throw refusedTargetOf(error);
	}
};

const foldOf = (name: string): string =>
	name
		.normalize("NFC")
		.toLowerCase()
		.toUpperCase()
		.toLowerCase()
		.normalize("NFC");

const nameListOf = async (directory: string): Promise<string[]> => {
	try {
		return await readdir(directory);
	} catch {
		return [];
	}
};

const refuseFoldedPart = async (
	directory: string,
	pathname: string,
): Promise<void> => {
	let parent = directory;
	for (const part of pathname.split(pathnameSeparator)) {
		const folded = foldOf(part);
		const nameList = await nameListOf(parent);
		if (nameList.some((name) => name !== part && foldOf(name) === folded)) {
			throw inputInvalidOf(pathnamePath);
		}
		parent = join(parent, part);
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

const placeOf = (execution: Execution): ExecutionPlace => ({
	taskId: execution.task_id,
	executionId: execution.id,
});

const dataOf = <Value>(parsed: z.ZodSafeParseResult<Value>): Value => {
	if (!parsed.success) {
		throw new MissionError(MissionErrorCode.inputInvalid, {
			detail: { path: parsed.error.issues[0]?.path.map(String) ?? [] },
		});
	}
	return parsed.data;
};

const isHighSurrogate = (text: string): boolean => {
	const code = text.charCodeAt(text.length - 1);
	return code >= 0xd800 && code <= 0xdbff;
};

const nameOf = (name: string): string => {
	const cut = name.trim().slice(0, evidenceNameLimit);
	return isHighSurrogate(cut) ? cut.slice(0, -1) : cut;
};

const lastOf = (result: TaskResult) => result.executionOutcomeList.at(-1);

const lastExecutionKindOf = (result: TaskResult) =>
	lastExecutionOf(result.executionOutcomeList.map((item) => item.outcome));

const errorTextOf = (error: KanthordError | undefined): string | null => {
	if (error === undefined) {
		return null;
	}
	const code = redactSecret(error.code);
	return Object.keys(error.detail).length === 0
		? code
		: `${code}${lineFeed}${toLine(JSON.stringify(redactDetail(error.detail)))}`;
};

const replaceFile = async (path: string, text: string): Promise<void> => {
	const draft = join(dirname(path), `.${randomUUID()}`);
	await writeFile(draft, text);
	await rename(draft, path);
};

const millisecondPerSecond = 1000;
const leaseLimitMs = LEASE_LIMIT_SECOND * millisecondPerSecond;
const heartbeatGraceMs = HEARTBEAT_GRACE_SECOND * millisecondPerSecond;
const noLease: Lease = {};

const isSameRuntime = (runtime: TaskRuntime, other: TaskRuntime): boolean =>
	runtime.status === other.status &&
	runtime.worker_id === other.worker_id &&
	runtime.visible_at === other.visible_at &&
	JSON.stringify(runtime.message) === JSON.stringify(other.message);

export const messageFileOf = (messageId: string): string =>
	`${messageDirectory}/${z.parse(Text, messageId)}.txt`;

const isOfExecution = (message: Message, execution: Execution): boolean =>
	message.execution_id === execution.id;

const withoutMessageOf = (
	runtime: TaskRuntime,
	execution: Execution,
): TaskRuntime => ({
	...runtime,
	message: runtime.message.filter(
		(message) => !isOfExecution(message, execution),
	),
});

const lostErrorOf = (execution: Execution): MissionError =>
	new MissionError(MissionErrorCode.executionHeartbeatLost, {
		detail:
			execution.heartbeat_at === undefined
				? { started_at: execution.started_at }
				: { heartbeat_at: execution.heartbeat_at },
	});

const limitErrorOf = (runtime: TaskRuntime): MissionError | undefined =>
	runtime.visible_at === undefined
		? undefined
		: new MissionError(MissionErrorCode.executionLimitTime, {
				detail: { visible_at: runtime.visible_at },
			});

const isPastDeadline = (runtime: TaskRuntime, now: number): boolean =>
	runtime.visible_at !== undefined && now >= runtime.visible_at;

const judgeErrorOf = (params: JudgeParams): MissionError | undefined => {
	if (isPastDeadline(params.runtime, params.now)) {
		return limitErrorOf(params.runtime);
	}
	const last = params.execution.heartbeat_at ?? params.execution.started_at;
	return params.now - last > heartbeatGraceMs
		? lostErrorOf(params.execution)
		: undefined;
};

const leftErrorOf = (params: JudgeParams): MissionError =>
	(isPastDeadline(params.runtime, params.now)
		? limitErrorOf(params.runtime)
		: undefined) ?? lostErrorOf(params.execution);

const taskNotHeldOf = (taskId: string): MissionError =>
	new MissionError(MissionErrorCode.taskNotHeld, { detail: { task: taskId } });

const reportedOf = <Result>(held: Held<Result>): Result => {
	if (held.left !== undefined) {
		report(held.left);
	}
	return held.result;
};

class FileRoot {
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

class FileStore {
	readonly #root: FileRoot;
	readonly #workerId: string;

	constructor(value: FileMissionParams) {
		const params = z.parse(FileMissionParams, value);
		this.#root = new FileRoot({ path: params.root, isLeftReported: true });
		this.#workerId = params.workerId;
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

	async #leaveUndelivered(undelivered: Undelivered): Promise<Execution> {
		let execution = undelivered.execution;
		const leftList = undelivered.runtime.message.filter((message) =>
			isOfExecution(message, execution),
		);
		if (leftList.length === 0) {
			return execution;
		}
		for (const message of leftList) {
			execution = await this.#writeMessageEvidence(execution, message);
		}
		await this.#root.writeRuntime(
			execution.task_id,
			withoutMessageOf(undelivered.runtime, execution),
		);
		return execution;
	}

	async #writeMessageEvidence(
		execution: Execution,
		message: Message,
	): Promise<Execution> {
		const pathname = messageFileOf(message.id);
		const place = `${fileDirectoryOf(placeOf(execution))}/${pathname}`;
		const target = join(this.#root.path, place);
		await mkdir(dirname(target), { recursive: true });
		await writeFile(target, redactText(message.text));
		const evidence: Evidence = {
			id: newId("evidence"),
			execution_id: execution.id,
			name: undeliveredEvidenceName,
			link: fileLinkOf(place),
			content: null,
		};
		await this.#writeEvidence(execution, evidence);
		return {
			...execution,
			evidence: [...execution.evidence, evidence.id].sort(),
		};
	}

	async #takeTask(taskId: string): Promise<Task | undefined> {
		const lock = await this.#root.lock(taskId);
		return this.#root.held(lock, this.#takeTaskLocked(taskId));
	}

	async #takeTaskLocked(taskId: string): Promise<Task | undefined> {
		const result = await this.#resultOf(taskId);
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
		const result = await this.#resultOf(input.taskId);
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
		const execution = this.#newExecution(result, input.platform);
		await this.#root.writeNew({
			directory: executionDirectoryOf(placeOf(execution)),
			text: writeRecord(executionDefinition, execution),
		});
		this.#root.remember(execution);
		return execution;
	}

	async add(value: EvidenceInput): Promise<void> {
		const input = dataOf(z.safeParse(EvidenceInput, value));
		const execution = await this.#runningOf(input.executionId);
		const lock = await this.#root.lock(execution.task_id);
		await this.#root.held(lock, this.#addLocked(input));
	}

	async #addLocked(input: EvidenceInput): Promise<void> {
		const current = await this.#runningOf(input.executionId);
		await this.#resultOf(current.task_id);
		const place =
			input.file === undefined
				? undefined
				: `${fileDirectoryOf(placeOf(current))}/${input.file.pathname}`;
		const created =
			input.file === undefined
				? undefined
				: await this.#copy(input.file, placeOf(current));
		try {
			await this.#writeEvidence(current, {
				id: newId("evidence"),
				execution_id: current.id,
				name: nameOf(input.name),
				link: place === undefined ? input.link : fileLinkOf(place),
				verification: input.verification,
				content: null,
			});
		} catch (error) {
			await this.#removeCopy(place);
			await removeDirectory(created);
			throw error;
		}
	}

	async close(value: CloseInput): Promise<Execution> {
		const input = dataOf(z.safeParse(CloseInput, value));
		const execution = await this.#runningOf(input.executionId);
		const lock = await this.#root.lock(execution.task_id);
		return this.#root.held(lock, this.#closeLocked(input));
	}

	async #closeLocked(input: CloseInput): Promise<Execution> {
		const current = await this.#runningOf(input.executionId);
		const runtime = (await this.#resultOf(current.task_id)).runtime;
		const isWaiting = runtime.message.some((message) =>
			isOfExecution(message, current),
		);
		if (isWaiting && input.error === undefined) {
			throw new MissionError(MissionErrorCode.messageWaiting, {
				detail: { execution: current.id },
			});
		}
		const ended = await this.#endedOf({
			execution: await this.#leaveUndelivered({
				execution: current,
				runtime,
			}),
			error: input.error,
			now: Date.now(),
		});
		await this.#root.writeExecution(ended);
		return ended;
	}

	async heartbeat(value: HeartbeatInput): Promise<Heartbeat> {
		const input = dataOf(z.safeParse(HeartbeatInput, value));
		const execution = await this.#knownOf(input.executionId);
		const lock = await this.#root.lock(execution.task_id);
		return this.#root.held(lock, this.#heartbeatLocked(input));
	}

	async #heartbeatLocked(input: HeartbeatInput): Promise<Heartbeat> {
		const current = await this.#knownOf(input.executionId);
		if (current.worker_id !== this.#workerId) {
			throw taskNotHeldOf(current.task_id);
		}
		const runtime = (await this.#resultOf(current.task_id)).runtime;
		if (current.ended_at !== undefined) {
			return { execution: current, status: runtime.status, message: [] };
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
		return { execution: beaten, status: runtime.status, message };
	}

	async endLeft(): Promise<EndedExecution[]> {
		const taskIdList = (await this.#root.readWhole()).taskResultList
			.filter((result) => result.runtime.worker_id === this.#workerId)
			.map((result) => result.taskId)
			.sort();
		const endedList: EndedExecution[] = [];
		for (const taskId of taskIdList) {
			const lock = await this.#root.lock(taskId);
			endedList.push(...(await this.#root.held(lock, this.#endLeftOf(taskId))));
		}
		return endedList;
	}

	async #endLeftOf(taskId: string): Promise<EndedExecution[]> {
		const result = await this.#resultOf(taskId);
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
		const opened = this.#newExecution(result, PlatformKind.container);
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
			result: await this.#resultOf(taskId),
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
		const runtime = (await this.#resultOf(params.execution.task_id)).runtime;
		const ended = await this.#endedOf({
			...params,
			execution: await this.#leaveUndelivered({
				execution: params.execution,
				runtime,
			}),
		});
		await this.#root.writeExecution(ended);
		const result = await this.#resultOf(ended.task_id);
		const status = await this.#move({
			result,
			to: this.#releaseStatusOf(result, TaskStatus.blocked),
			lease: noLease,
		});
		return { execution: ended, status, message: [] };
	}

	#newExecution(
		result: TaskResult,
		platform: Execution["platform"],
	): Execution {
		const last = lastOf(result);
		return {
			id: newId("execution"),
			task_id: result.taskId,
			worker_id: this.#workerId,
			platform,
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
			error: errorTextOf(params.error),
		};
	}

	async #writeEvidence(
		execution: Execution,
		evidence: Evidence,
	): Promise<void> {
		const directory = evidenceDirectoryOf({
			...placeOf(execution),
			evidenceId: evidence.id,
		});
		await this.#root.writeNew({
			directory,
			text: writeRecord(evidenceDefinition, evidence),
		});
		try {
			await this.#root.writeExecution({
				...execution,
				evidence: [...execution.evidence, evidence.id].sort(),
			});
		} catch (error) {
			await rm(join(this.#root.path, directory), {
				recursive: true,
				force: true,
			});
			throw error;
		}
	}

	async #copy(
		file: EvidenceFile,
		place: ExecutionPlace,
	): Promise<string | undefined> {
		const directory = join(this.#root.path, fileDirectoryOf(place));
		await refuseFoldedPart(directory, file.pathname);
		const text = redactText(await readSource(file.source));
		const target = join(directory, file.pathname);
		const created = await makeParent(target);
		try {
			await writeFile(target, text, { flag: "wx" });
		} catch (error) {
			await removeDirectory(created);
			throw refusedTargetOf(error);
		}
		return created;
	}

	async #removeCopy(place: string | undefined): Promise<void> {
		if (place !== undefined) {
			await rm(join(this.#root.path, place), { force: true });
		}
	}

	async #knownOf(executionId: string): Promise<Execution> {
		const execution = await this.#root.executionOf(executionId);
		if (execution === undefined) {
			throw new MissionError(MissionErrorCode.executionUnknown, {
				detail: { execution: executionId },
			});
		}
		return execution;
	}

	async #runningOf(executionId: string): Promise<Execution> {
		const execution = await this.#root.executionOf(executionId);
		if (execution === undefined || execution.ended_at !== undefined) {
			throw new MissionError(MissionErrorCode.executionUnknown, {
				detail: { execution: executionId },
			});
		}
		return execution;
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
		const result = await this.#resultOf(taskId);
		this.#requireHolder(result);
		return result;
	}

	async #resultOf(taskId: string): Promise<TaskResult> {
		const result = await this.#root.resultOf(taskId);
		if (result === undefined) {
			throw taskNotHeldOf(taskId);
		}
		return result;
	}
}

const Store = z.instanceof(FileStore);

class FileExecution implements MissionExecution {
	readonly #store: FileStore;

	constructor(store: FileStore) {
		this.#store = z.parse(Store, store);
	}

	async open(input: OpenInput): Promise<Execution> {
		return this.#store.open(dataOf(z.safeParse(OpenInput, input)));
	}

	async close(input: CloseInput): Promise<Execution> {
		return this.#store.close(dataOf(z.safeParse(CloseInput, input)));
	}

	async heartbeat(input: HeartbeatInput): Promise<Heartbeat> {
		return this.#store.heartbeat(dataOf(z.safeParse(HeartbeatInput, input)));
	}
}

class FileEvidence implements MissionEvidence {
	readonly #store: FileStore;

	constructor(store: FileStore) {
		this.#store = z.parse(Store, store);
	}

	async add(input: EvidenceInput): Promise<void> {
		return this.#store.add(dataOf(z.safeParse(EvidenceInput, input)));
	}
}

export class FileMission implements Mission {
	readonly execution: MissionExecution;
	readonly evidence: MissionEvidence;
	readonly #store: FileStore;

	constructor(params: FileMissionParams) {
		this.#store = new FileStore(z.parse(FileMissionParams, params));
		this.execution = new FileExecution(this.#store);
		this.evidence = new FileEvidence(this.#store);
	}

	async acquire(selector: Selector): Promise<Task | undefined> {
		return this.#store.acquire(dataOf(z.safeParse(Selector, selector)));
	}

	async release(input: ReleaseInput): Promise<Outcome> {
		return this.#store.release(dataOf(z.safeParse(ReleaseInput, input)));
	}

	endLeft(): Promise<EndedExecution[]> {
		return this.#store.endLeft();
	}
}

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
