import { createWriteStream } from "node:fs";
import { finished } from "node:stream/promises";
import { KanthordError } from "@kanthord/contracts/src/error.ts";
import {
	ClientError,
	ClientErrorCode,
	PlatformConfig,
} from "@kanthord/contracts/src/v1/client.ts";
import type {
	Execution,
	Measurement,
} from "@kanthord/contracts/src/v1/execution.ts";
import { Revision } from "@kanthord/contracts/src/v1/execution.ts";
import {
	GitHostError,
	GitHostErrorCode,
} from "@kanthord/contracts/src/v1/git-host.ts";
import { GitIdentity } from "@kanthord/contracts/src/v1/git-identity.ts";
import { Selector } from "@kanthord/contracts/src/v1/label.ts";
import {
	type Heartbeat,
	Mission,
	MissionError,
	MissionErrorCode,
} from "@kanthord/contracts/src/v1/mission.ts";
import type { Outcome } from "@kanthord/contracts/src/v1/outcome.ts";
import {
	coderOutputDefinition,
	OutputFileError,
} from "@kanthord/contracts/src/v1/output.ts";
import {
	Llm,
	modelTextOf,
	PlatformFactory,
	PlatformKind,
} from "@kanthord/contracts/src/v1/platform.ts";
import { RepositoryError } from "@kanthord/contracts/src/v1/repository.ts";
import { type Task, TaskStatus } from "@kanthord/contracts/src/v1/task.ts";
import { z } from "zod";
import { measurementOf } from "../measurement.ts";
import { RepositoryStore } from "../repository.ts";
import { Attempt, Closing, placeOf, workDirectoryOf } from "./attempt.ts";
import { branchOf, RepositoryConfigMap } from "./branch.ts";
import { CostLimit } from "./cost.ts";
import { AttemptEvidence } from "./evidence.ts";
import { CoderPass, GitHostMap, type Guard } from "./pass.ts";
import { promptOf, roundPromptOf } from "./prompt.ts";
import { Pulse } from "./pulse.ts";
import { deadlineErrorOf, lostErrorOf, stopErrorOf } from "./stop-error.ts";
import { workBindingOf } from "./target.ts";

const CoderWorkerParams = z.object({
	selector: Selector,
	mission: Mission,
	factory: PlatformFactory,
	repository: RepositoryStore,
	llm: Llm,
	revision: Revision,
	directory: z.string(),
	platform: PlatformConfig,
	repositoryConfig: RepositoryConfigMap,
	identity: GitIdentity,
	gitHostMap: GitHostMap,
	heartbeatPeriodMs: z.int().positive(),
});
export type CoderWorkerParams = z.infer<typeof CoderWorkerParams>;

export const ExecutionLine = z.object({
	taskId: z.string(),
	executionId: z.string(),
	outcome: z.literal([TaskStatus.completed, TaskStatus.blocked]),
	pr: z.string().optional(),
});
export type ExecutionLine = z.infer<typeof ExecutionLine>;

export interface WorkerResult {
	isAcquired: boolean;
	line: ExecutionLine | undefined;
}

const nameOf = (execution: Execution): string => execution.id.replace("_", "-");

const stateCodeList: string[] = [
	ClientErrorCode.directoryUncommitted,
	ClientErrorCode.directoryUnreadable,
];

const isWorkError = (error: unknown): boolean =>
	error instanceof OutputFileError ||
	error instanceof RepositoryError ||
	(error instanceof GitHostError && error.code === GitHostErrorCode.prFailed) ||
	(error instanceof ClientError && stateCodeList.includes(error.code));

const workErrorOf = (error: unknown): unknown => {
	if (!isWorkError(error)) {
		throw error;
	}
	return error;
};

const isWaitingError = (error: unknown): boolean =>
	error instanceof MissionError &&
	error.code === MissionErrorCode.messageWaiting;

const skippedOf = (error: unknown): undefined => {
	const isNotExecuting =
		error instanceof MissionError &&
		error.code === MissionErrorCode.taskNotExecuting;
	if (!isNotExecuting) {
		throw error;
	}
	return undefined;
};

const ignore = (): undefined => undefined;

const executionErrorOf = (attempt: Attempt, error: unknown): unknown => {
	if (error instanceof MissionError && !attempt.isStopped) {
		throw error;
	}
	return error;
};

const lineOf = (attempt: Attempt, outcome: Outcome): ExecutionLine => ({
	taskId: attempt.task.id,
	executionId: attempt.execution.id,
	outcome,
	pr: attempt.pr,
});

export class CoderWorker {
	readonly #params: CoderWorkerParams;
	readonly #evidence: AttemptEvidence;
	readonly #pass: CoderPass;
	#stopReason: KanthordError | undefined;
	#current: Attempt | undefined;

	constructor(params: CoderWorkerParams) {
		z.parse(CoderWorkerParams, params);
		this.#params = params;
		this.#evidence = new AttemptEvidence(params.mission.evidence);
		this.#pass = new CoderPass(params);
	}

	get isStopped(): boolean {
		return this.#stopReason !== undefined;
	}

	stop(reason: KanthordError): void {
		z.parse(z.instanceof(KanthordError), reason);
		this.#stopReason ??= reason;
		if (this.#current !== undefined) {
			this.#stopAttempt(this.#current, reason);
		}
	}

	async ready(): Promise<PlatformKind> {
		return this.#params.factory.ready();
	}

	async run(platformKind: PlatformKind): Promise<WorkerResult> {
		const kind = z.parse(z.enum(PlatformKind), platformKind);
		const mission = this.#params.mission;
		if (this.isStopped) {
			return { isAcquired: false, line: undefined };
		}
		const task = await mission.acquire(this.#params.selector);
		if (task === undefined) {
			return { isAcquired: false, line: undefined };
		}
		const execution = await this.#open(task, kind);
		if (execution === undefined) {
			return { isAcquired: true, line: undefined };
		}
		const place = await placeOf(this.#params.directory, execution);
		const attempt = new Attempt({ task, execution, kind, place });
		attempt.costLimit = this.#costLimitOf(attempt);
		const pulse = new Pulse({
			execution: this.#params.mission.execution,
			executionId: execution.id,
			alone: attempt.alone,
			periodMs: this.#params.heartbeatPeriodMs,
		});
		this.#current = attempt;
		if (this.#stopReason !== undefined) {
			this.#stopAttempt(attempt, this.#stopReason);
		}
		void this.#listen(attempt, pulse).catch(() => this.#silence(attempt));
		try {
			return { isAcquired: true, line: await this.#finish(attempt, pulse) };
		} finally {
			pulse.end();
			this.#current = undefined;
		}
	}

	async #finish(attempt: Attempt, pulse: Pulse): Promise<ExecutionLine> {
		const mission = this.#params.mission;
		const error = await this.#attempt(attempt);
		if (attempt.lost !== undefined) {
			return lineOf(attempt, TaskStatus.blocked);
		}
		if (attempt.isSilent) {
			return this.#endSilent(attempt);
		}
		const isClosed =
			attempt.closing !== Closing.open ||
			(await this.#close(attempt, error).catch((closeError) =>
				this.#requireJudged(attempt, closeError),
			));
		if (!isClosed || attempt.closing === Closing.judged) {
			return lineOf(attempt, TaskStatus.blocked);
		}
		pulse.end();
		const outcome = await mission.release({ taskId: attempt.task.id });
		return lineOf(attempt, outcome);
	}

	async #close(attempt: Attempt, error: unknown): Promise<boolean> {
		using _slot = await attempt.alone.take();
		await attempt.keeping;
		await this.#evidence.addUndelivered(attempt);
		await this.#evidence.addOutput(attempt);
		await this.#evidence.addError(attempt, error);
		await this.#params.mission.execution.close({
			executionId: attempt.execution.id,
			error: attempt.reason ?? this.#codeOf(error),
			measurement: await this.#measurementOf(attempt),
		});
		return this.#closed(attempt, Closing.closed);
	}

	async #measurementOf(attempt: Attempt): Promise<Measurement> {
		return {
			...(await measurementOf(attempt.place.event)),
			correction: { ...attempt.correction },
		};
	}

	#costLimitOf(attempt: Attempt): CostLimit | undefined {
		const limit = this.#params.llm.cost_limit_usd;
		if (limit === undefined) {
			return undefined;
		}
		const costLimit = new CostLimit(limit);
		void costLimit.reached.then((error) => this.#stopAttempt(attempt, error));
		return costLimit;
	}

	async #listen(attempt: Attempt, pulse: Pulse): Promise<void> {
		for await (const heartbeat of pulse) {
			this.#hear(attempt, heartbeat);
		}
		if (pulse.isSilent) {
			this.#silence(attempt);
		}
	}

	async #closeWork(attempt: Attempt): Promise<boolean> {
		await attempt.keeping;
		await this.#evidence.addOutput(attempt);
		const measurement = await this.#measurementOf(attempt);
		return this.#params.mission.execution
			.close({ executionId: attempt.execution.id, measurement })
			.then(
				() => this.#closed(attempt, Closing.closed),
				(error) => this.#closeRefused(attempt, error),
			);
	}

	#closed(attempt: Attempt, closing: Closing): boolean {
		attempt.closing = closing;
		return true;
	}

	async #closeRefused(attempt: Attempt, error: unknown): Promise<boolean> {
		if (isWaitingError(error)) {
			return false;
		}
		await this.#requireJudged(attempt, error);
		return this.#closed(attempt, Closing.judged);
	}

	async #requireJudged(attempt: Attempt, error: unknown): Promise<boolean> {
		const heartbeat = await this.#params.mission.execution
			.heartbeat({ executionId: attempt.execution.id })
			.catch(() => {
				throw error;
			});
		if (heartbeat.execution.ended_at === undefined) {
			throw error;
		}
		return false;
	}

	async #endSilent(attempt: Attempt): Promise<ExecutionLine> {
		const mission = this.#params.mission;
		await attempt.keeping;
		await this.#evidence.addUndelivered(attempt);
		await mission.execution
			.close({
				executionId: attempt.execution.id,
				error: attempt.reason ?? lostErrorOf(attempt),
				measurement: await this.#measurementOf(attempt),
			})
			.catch(ignore);
		await mission.release({ taskId: attempt.task.id }).catch(ignore);
		return lineOf(attempt, TaskStatus.blocked);
	}

	#hear(attempt: Attempt, heartbeat: Heartbeat): void {
		if (attempt.closing !== Closing.open) {
			return;
		}
		if (heartbeat.execution.ended_at !== undefined) {
			attempt.lost = heartbeat.execution;
			this.#halt(attempt);
			return;
		}
		attempt.heartbeatAt = heartbeat.execution.heartbeat_at;
		this.#evidence.keepList(attempt, attempt.inbox.add(heartbeat.message));
		if (heartbeat.status !== TaskStatus.executing) {
			this.#stopAttempt(attempt, stopErrorOf(attempt, heartbeat));
		}
		const deadlineError = deadlineErrorOf(heartbeat);
		if (deadlineError !== undefined) {
			this.#stopAttempt(attempt, deadlineError);
		}
	}

	#silence(attempt: Attempt): void {
		attempt.isSilent = true;
		this.#stopAttempt(attempt, lostErrorOf(attempt));
	}

	#stopAttempt(attempt: Attempt, reason: KanthordError): void {
		attempt.reason ??= reason;
		this.#halt(attempt);
	}

	#halt(attempt: Attempt): void {
		if (attempt.isStopped) {
			return;
		}
		attempt.isStopped = true;
		attempt.abort.abort();
		void this.#end(attempt).catch(ignore);
	}

	async #end(attempt: Attempt): Promise<void> {
		await attempt.agent?.stop();
		await attempt.platform?.stop();
	}

	async #open(task: Task, kind: PlatformKind): Promise<Execution | undefined> {
		try {
			return await this.#params.mission.execution.open({
				taskId: task.id,
				platform: kind,
				model: modelTextOf(this.#params.llm),
				revision: this.#params.revision,
			});
		} catch (error) {
			return skippedOf(error);
		}
	}

	async #attempt(attempt: Attempt): Promise<unknown> {
		try {
			await this.#work(attempt);
			return undefined;
		} catch (error) {
			return executionErrorOf(attempt, error);
		} finally {
			await attempt.agent?.stop();
			await attempt.platform?.stop();
		}
	}

	async #work(attempt: Attempt): Promise<void> {
		attempt.requireGoing();
		attempt.branch = branchOf(attempt.task, this.#params.repositoryConfig);
		await this.#params.repository.requireBranch(attempt.branch);
		attempt.requireGoing();
		const prepared = await this.#params.repository.prepare(
			workBindingOf(attempt.task),
			attempt.abort.signal,
		);
		attempt.requireGoing();
		const container = this.#params.platform[attempt.kind];
		const platform = this.#params.factory.create(attempt.kind, {
			name: nameOf(attempt.execution),
			repository: { copy: prepared.copy, commit: prepared.commit },
			directory: await workDirectoryOf({
				place: attempt.place,
				imageDirectory: container?.image_directory,
			}),
			output: attempt.place.output,
			session: attempt.place.session,
			memoryLimitMegabyte: container?.memory_limit_megabyte,
			cpuLimit: container?.cpu_limit,
		});
		attempt.platform = platform;
		attempt.prepared = prepared;
		attempt.commit = prepared.commit;
		await platform.start();
		attempt.requireGoing();
		const agent = platform.agent({ output: coderOutputDefinition });
		attempt.agent = agent;
		await agent.start();
		const event = createWriteStream(attempt.place.event);
		try {
			await this.#roundList(attempt, { agent, platform, event, prepared });
		} finally {
			event.end();
			await finished(event);
		}
	}

	async #roundList(attempt: Attempt, guard: Guard): Promise<void> {
		let prompt = promptOf(attempt.task);
		for (;;) {
			const error = await this.#pass
				.run(attempt, { guard, prompt })
				.then(ignore, workErrorOf);
			attempt.requireGoing();
			if (await this.#endWork(attempt, error)) {
				return;
			}
			prompt = await this.#roundPromptOf(attempt);
		}
	}

	async #endWork(attempt: Attempt, error: unknown): Promise<boolean> {
		while (!attempt.inbox.isWaiting) {
			const isClosed = await this.#closeLast(attempt, error);
			if (isClosed) {
				return true;
			}
		}
		return false;
	}

	async #closeLast(attempt: Attempt, error: unknown): Promise<boolean> {
		using _slot = await attempt.alone.take();
		await this.#takeLast(attempt);
		if (attempt.inbox.isWaiting) {
			return false;
		}
		if (error !== undefined) {
			throw error;
		}
		return this.#closeWork(attempt);
	}

	async #takeLast(attempt: Attempt): Promise<void> {
		const heartbeat = await this.#params.mission.execution
			.heartbeat({ executionId: attempt.execution.id })
			.catch(ignore);
		if (heartbeat !== undefined) {
			this.#hear(attempt, heartbeat);
		}
		attempt.requireGoing();
	}

	async #roundPromptOf(attempt: Attempt): Promise<string> {
		await this.#pass.viewPr(attempt);
		const message = attempt.inbox.takeFirst();
		this.#evidence.keepList(attempt, message === undefined ? [] : [message]);
		attempt.round += 1;
		return roundPromptOf({
			message: message?.text ?? "",
			verification: attempt.task.verification,
			resultList: attempt.resultList,
			pr: attempt.prView,
		});
	}

	#codeOf(error: unknown): KanthordError | undefined {
		if (error === undefined || error instanceof KanthordError) {
			return error;
		}
		return new ClientError(ClientErrorCode.executionUnexpected, {
			detail: {
				name: error instanceof Error ? error.constructor.name : typeof error,
			},
		});
	}
}
