import { randomUUID } from "node:crypto";
import {
	mkdirSync,
	readdirSync,
	readFileSync,
	renameSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import type { KanthordError } from "@kanthord/contracts/src/error.ts";
import { toLine } from "@kanthord/contracts/src/text.ts";
import {
	type DirectoryResult,
	readDirectory,
	type TaskResult,
} from "@kanthord/contracts/src/v1/directory.ts";
import {
	type Evidence,
	evidenceDefinition,
} from "@kanthord/contracts/src/v1/evidence.ts";
import {
	type Execution,
	executionDefinition,
} from "@kanthord/contracts/src/v1/execution.ts";
import { newId } from "@kanthord/contracts/src/v1/id.ts";
import {
	matchSelector,
	type Selector,
} from "@kanthord/contracts/src/v1/label.ts";
import {
	fileDirectoryOf,
	fileLinkOf,
	recordDirectoryOf,
	recordFile,
	recordFileOf,
	runtimeFileOf,
} from "@kanthord/contracts/src/v1/layout.ts";
import {
	CloseInput,
	type EvidenceFile,
	EvidenceInput,
	type Mission,
	MissionError,
	MissionErrorCode,
	type MissionEvidence,
	type MissionExecution,
	OpenInput,
	ReleaseInput,
} from "@kanthord/contracts/src/v1/mission.ts";
import type { Outcome } from "@kanthord/contracts/src/v1/outcome.ts";
import { readRecord, writeRecord } from "@kanthord/contracts/src/v1/record.ts";
import { writeRuntime } from "@kanthord/contracts/src/v1/runtime.ts";
import { redactSecret } from "@kanthord/contracts/src/v1/secret.ts";
import {
	lastExecutionOf,
	Mover,
	moveStatus,
} from "@kanthord/contracts/src/v1/status.ts";
import { type Task, TaskStatus } from "@kanthord/contracts/src/v1/task.ts";
import type { z } from "zod";
import { withLock } from "./lock.ts";
import { redactDetail, redactText } from "./redact.ts";

export interface FileMissionParams {
	root: string;
	workerId: string;
}

interface MoveParams {
	result: TaskResult;
	to: TaskStatus;
}

interface RecordWrite {
	table: "execution" | "evidence";
	id: string;
	text: string;
}

const evidenceNameLimit = 200;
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

const readSource = (source: string): string => {
	try {
		return readFileSync(source, "utf8");
	} catch (error) {
		throw isSystemError(error) && refusedSourceReasonList.includes(error.code)
			? inputInvalidOf(sourcePath, error)
			: error;
	}
};

const removeDirectory = (directory: string | undefined): void => {
	if (directory !== undefined) {
		rmSync(directory, { recursive: true, force: true });
	}
};

const makeParent = (target: string): string | undefined => {
	try {
		return mkdirSync(dirname(target), { recursive: true });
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

const nameListOf = (directory: string): string[] => {
	try {
		return readdirSync(directory);
	} catch {
		return [];
	}
};

const refuseFoldedPart = (directory: string, pathname: string): void => {
	let parent = directory;
	for (const part of pathname.split(pathnameSeparator)) {
		const folded = foldOf(part);
		if (
			nameListOf(parent).some(
				(name) => name !== part && foldOf(name) === folded,
			)
		) {
			throw inputInvalidOf(pathnamePath);
		}
		parent = join(parent, part);
	}
};

const checkedOf = <Schema extends z.ZodType>(
	schema: Schema,
	value: unknown,
): z.output<Schema> => {
	const parsed = schema.safeParse(value);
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

const replaceFile = (path: string, text: string): void => {
	const draft = join(dirname(path), `.${randomUUID()}`);
	writeFileSync(draft, text);
	renameSync(draft, path);
};

class FileStore {
	readonly #root: string;
	readonly #workerId: string;

	constructor(params: FileMissionParams) {
		this.#root = params.root;
		this.#workerId = params.workerId;
	}

	async acquire(selector: Selector): Promise<Task | undefined> {
		const candidateList = readDirectory(this.#root)
			.taskResultList.filter(
				(result) =>
					result.status === TaskStatus.available &&
					matchSelector(selector, result.task.label ?? {}),
			)
			.map((result) => result.taskId)
			.sort();
		for (const taskId of candidateList) {
			const task = await this.#take(taskId);
			if (task !== undefined) {
				return task;
			}
		}
		return undefined;
	}

	async release(value: ReleaseInput): Promise<Outcome> {
		const input = checkedOf(ReleaseInput, value);
		return this.#underLock(input.taskId, async () => {
			const result = this.#resultOf(this.#read(), input.taskId);
			const last = lastOf(result);
			if (last === undefined || last.execution.worker_id !== this.#workerId) {
				throw new MissionError(MissionErrorCode.taskNotHeld, {
					detail: { task: input.taskId },
				});
			}
			if (last.outcome === undefined) {
				throw new MissionError(MissionErrorCode.executionRunning, {
					detail: { execution: last.executionId },
				});
			}
			this.#move({ result, to: this.#releaseStatusOf(result, last.outcome) });
			return last.outcome;
		});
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

	async #take(taskId: string): Promise<Task | undefined> {
		return this.#underLock(taskId, async () => {
			const result = this.#resultOf(this.#read(), taskId);
			if (result.status !== TaskStatus.available) {
				return undefined;
			}
			this.#move({ result, to: TaskStatus.executing });
			return result.task;
		});
	}

	async open(value: OpenInput): Promise<Execution> {
		const input = checkedOf(OpenInput, value);
		return this.#underLock(input.taskId, async () => {
			const result = this.#resultOf(this.#read(), input.taskId);
			if (result.status !== TaskStatus.executing) {
				throw new MissionError(MissionErrorCode.taskNotExecuting, {
					detail: { task: input.taskId, status: result.status },
				});
			}
			const last = lastOf(result);
			if (last !== undefined && last.outcome === undefined) {
				throw new MissionError(MissionErrorCode.executionRunning, {
					detail: { execution: last.executionId },
				});
			}
			const execution: Execution = {
				id: newId("execution"),
				task_id: input.taskId,
				worker_id: this.#workerId,
				platform: input.platform,
				started_at: Math.max(Date.now(), last?.execution.ended_at ?? 0),
				evidence: [],
				error: null,
			};
			this.#writeNew({
				table: "execution",
				id: execution.id,
				text: writeRecord(executionDefinition, execution),
			});
			return execution;
		});
	}

	async add(value: EvidenceInput): Promise<void> {
		const input = checkedOf(EvidenceInput, value);
		const execution = this.#runningOf(input.executionId);
		await this.#underLock(execution.task_id, async () => {
			const current = this.#runningOf(input.executionId);
			const place =
				input.file === undefined
					? undefined
					: `${fileDirectoryOf(current.id)}/${input.file.pathname}`;
			const created =
				input.file === undefined
					? undefined
					: this.#copy(input.file, current.id);
			try {
				this.#writeEvidence(current, {
					id: newId("evidence"),
					execution_id: current.id,
					name: nameOf(input.name),
					link: place === undefined ? undefined : fileLinkOf(place),
					verification: input.verification,
					content: null,
				});
			} catch (error) {
				this.#removeCopy(place);
				removeDirectory(created);
				throw error;
			}
		});
	}

	async close(value: CloseInput): Promise<Execution> {
		const input = checkedOf(CloseInput, value);
		const execution = this.#runningOf(input.executionId);
		return this.#underLock(execution.task_id, async () => {
			const current = this.#runningOf(input.executionId);
			const evidenceIdList = this.#read()
				.evidenceList.filter((evidence) => evidence.execution_id === current.id)
				.map((evidence) => evidence.id)
				.sort();
			const ended: Execution = {
				...current,
				ended_at: Math.max(Date.now(), current.started_at),
				evidence: evidenceIdList,
				error: errorTextOf(input.error),
			};
			replaceFile(
				join(this.#root, recordFileOf("execution", current.id)),
				writeRecord(executionDefinition, ended),
			);
			return ended;
		});
	}

	#writeEvidence(execution: Execution, evidence: Evidence): void {
		this.#writeNew({
			table: "evidence",
			id: evidence.id,
			text: writeRecord(evidenceDefinition, evidence),
		});
		try {
			replaceFile(
				join(this.#root, recordFileOf("execution", execution.id)),
				writeRecord(executionDefinition, {
					...execution,
					evidence: [...execution.evidence, evidence.id].sort(),
				}),
			);
		} catch (error) {
			rmSync(join(this.#root, recordDirectoryOf("evidence", evidence.id)), {
				recursive: true,
				force: true,
			});
			throw error;
		}
	}

	#copy(file: EvidenceFile, executionId: string): string | undefined {
		const directory = join(this.#root, fileDirectoryOf(executionId));
		refuseFoldedPart(directory, file.pathname);
		const text = redactText(readSource(file.source));
		const target = join(directory, file.pathname);
		const created = makeParent(target);
		try {
			writeFileSync(target, text, { flag: "wx" });
		} catch (error) {
			removeDirectory(created);
			throw refusedTargetOf(error);
		}
		return created;
	}

	#removeCopy(place: string | undefined): void {
		if (place !== undefined) {
			rmSync(join(this.#root, place), { force: true });
		}
	}

	#runningOf(executionId: string): Execution {
		const execution = this.#executionOf(executionId);
		if (execution === undefined || execution.ended_at !== undefined) {
			throw new MissionError(MissionErrorCode.executionUnknown, {
				detail: { execution: executionId },
			});
		}
		return execution;
	}

	#executionOf(executionId: string): Execution | undefined {
		try {
			return readRecord(
				executionDefinition,
				readFileSync(
					join(this.#root, recordFileOf("execution", executionId)),
					"utf8",
				),
			);
		} catch {
			return undefined;
		}
	}

	#writeNew(write: RecordWrite): void {
		const table = join(this.#root, write.table);
		const draft = join(table, `.${write.id}`);
		mkdirSync(draft, { recursive: true });
		writeFileSync(join(draft, recordFile), write.text);
		renameSync(draft, join(table, write.id));
	}

	#move(params: MoveParams): void {
		if (params.to === params.result.status) {
			return;
		}
		const status = moveStatus({
			from: params.result.status,
			to: params.to,
			lastExecution: lastExecutionKindOf(params.result),
			mover: Mover.worker,
			task: params.result.task,
		});
		replaceFile(
			join(this.#root, runtimeFileOf(params.result.taskId)),
			writeRuntime({ status }),
		);
	}

	#read(): DirectoryResult {
		return readDirectory(this.#root);
	}

	#resultOf(directory: DirectoryResult, taskId: string): TaskResult {
		const result = directory.taskResultList.find(
			(item) => item.taskId === taskId,
		);
		if (result === undefined) {
			throw new MissionError(MissionErrorCode.taskNotHeld, {
				detail: { task: taskId },
			});
		}
		return result;
	}

	#underLock<Result>(
		taskId: string,
		use: () => Promise<Result>,
	): Promise<Result> {
		return withLock(join(this.#root, recordDirectoryOf("task", taskId)), use);
	}
}

class FileExecution implements MissionExecution {
	readonly #store: FileStore;

	constructor(store: FileStore) {
		this.#store = store;
	}

	open(input: OpenInput): Promise<Execution> {
		return this.#store.open(input);
	}

	close(input: CloseInput): Promise<Execution> {
		return this.#store.close(input);
	}
}

class FileEvidence implements MissionEvidence {
	readonly #store: FileStore;

	constructor(store: FileStore) {
		this.#store = store;
	}

	add(input: EvidenceInput): Promise<void> {
		return this.#store.add(input);
	}
}

export class FileMission implements Mission {
	readonly execution: MissionExecution;
	readonly evidence: MissionEvidence;
	readonly #store: FileStore;

	constructor(params: FileMissionParams) {
		this.#store = new FileStore(params);
		this.execution = new FileExecution(this.#store);
		this.evidence = new FileEvidence(this.#store);
	}

	acquire(selector: Selector): Promise<Task | undefined> {
		return this.#store.acquire(selector);
	}

	release(input: ReleaseInput): Promise<Outcome> {
		return this.#store.release(input);
	}
}
