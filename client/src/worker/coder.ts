import { createWriteStream } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { PassThrough, type Writable } from "node:stream";
import { finished } from "node:stream/promises";
import { errorListOf, KanthordError } from "@kanthord/contracts/src/error.ts";
import { Limit } from "@kanthord/contracts/src/parallel.ts";
import { GitIdentity } from "@kanthord/contracts/src/v1/agent.ts";
import {
	ClientError,
	ClientErrorCode,
} from "@kanthord/contracts/src/v1/client.ts";
import type { Execution } from "@kanthord/contracts/src/v1/execution.ts";
import {
	type GitHost,
	GitHostError,
	GitHostErrorCode,
	GitHostKind,
	githubRepositoryKey,
	hostRepositoryOf,
	PrState,
	type PrView,
} from "@kanthord/contracts/src/v1/git-host.ts";
import { Selector } from "@kanthord/contracts/src/v1/label.ts";
import {
	type Heartbeat,
	type HeartbeatInput,
	Mission,
	MissionError,
	MissionErrorCode,
} from "@kanthord/contracts/src/v1/mission.ts";
import type { Outcome } from "@kanthord/contracts/src/v1/outcome.ts";
import {
	type CoderOutput,
	coderOutputDefinition,
	OutputErrorCode,
	OutputFileError,
	verdictErrorCodeByVerdict,
} from "@kanthord/contracts/src/v1/output.ts";
import {
	type Agent,
	Llm,
	type Platform,
	PlatformFactory,
	PlatformKind,
} from "@kanthord/contracts/src/v1/platform.ts";
import { RepositoryError } from "@kanthord/contracts/src/v1/repository.ts";
import {
	type Message,
	type Task,
	TaskStatus,
} from "@kanthord/contracts/src/v1/task.ts";
import { z } from "zod";
import { OUTPUT_CHECK_LIMIT, STATE_CHECK_LIMIT_GIT } from "../constant.ts";
import { type PreparedRepository, RepositoryStore } from "../repository.ts";
import { prBodyOf } from "./body.ts";
import { branchOf, RepositoryConfigMap } from "./branch.ts";
import { bundleOf } from "./bundle.ts";
import { Inbox } from "./inbox.ts";
import {
	outputPathname,
	outputSendBackOf,
	promptOf,
	roundPromptOf,
	stateSendBackOf,
	type VerificationResult,
} from "./prompt.ts";
import { Pulse } from "./pulse.ts";
import { settleWatchOf } from "./settle.ts";
import {
	isClean,
	type State,
	type StateCheck,
	StateKind,
	stateCheckByKind,
} from "./state.ts";

const CoderWorkerParams = z.object({
	selector: Selector,
	mission: Mission,
	factory: PlatformFactory,
	repository: RepositoryStore,
	llm: Llm,
	directory: z.string(),
	repositoryConfig: RepositoryConfigMap,
	identity: GitIdentity,
	gitHostMap: z.custom<ReadonlyMap<GitHostKind, GitHost>>(
		(value) => value instanceof Map,
	),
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

interface ExecutionPlace {
	root: string;
	work: string;
	output: string;
	session: string;
	evidence: string;
}

interface VerificationStep {
	command: string;
	number: number;
}

interface Attempt {
	task: Task;
	execution: Execution;
	kind: PlatformKind;
	place: ExecutionPlace;
	commit: string;
	branch: string;
	prepared: PreparedRepository | undefined;
	pr: string | undefined;
	platform: Platform | undefined;
	agent: Agent<CoderOutput> | undefined;
	output: CoderOutput | undefined;
	abort: AbortController;
	isStopped: boolean;
	reason: KanthordError | undefined;
	lost: Execution | undefined;
	isSilent: boolean;
	heartbeatAt: number | undefined;
	inbox: Inbox;
	keeping: Promise<void>;
	alone: Limit;
	round: number;
	resultList: VerificationResult[];
	prView: PrView | undefined;
	pushed: string | undefined;
	outputRound: number | undefined;
	closing: Closing;
}

interface Settle {
	output: CoderOutput | undefined;
	errorList: KanthordError[];
}

interface Guard {
	agent: Agent<CoderOutput>;
	platform: Platform;
	event: Writable;
	prepared: PreparedRepository;
}

interface PublishStep {
	platform: Platform;
	prepared: PreparedRepository;
	state: State;
	isPassed: boolean;
}

interface SendBackCount {
	output: number;
	state: number;
}

interface TurnParams {
	guard: Guard;
	prompt: string;
}

interface KeptFile {
	name: string;
	message: Message;
}

const Closing = {
	open: "open",
	closed: "closed",
	judged: "judged",
} as const;
type Closing = (typeof Closing)[keyof typeof Closing];

const executionDirectory = "execution";
const eventFile = "event.jsonl";
const verificationDirectory = "verification";
const outputEvidenceName = "Agent output";
const errorEvidenceName = "Worker error";
const prEvidenceName = "Pull request";
const messageEvidenceName = "Message";
const undeliveredEvidenceName = "Undelivered message";
const messageDirectory = "message";
const roundDirectory = "round";
const bundleFile = "bundle";
const errorFile = "error.txt";
const joinedOutputLine = "exec 2>&1";
const outputScope = "error.output.";
const stateKind = StateKind.git;
const outputColumnByHeading: [string, keyof CoderOutput][] = [
	["Summary", "summary"],
	["Decision", "decision"],
	["Remaining", "remaining"],
	["Blocker", "blocker"],
	["Suggestion", "suggestion"],
];

const nameOf = (execution: Execution): string => execution.id.replace("_", "-");

const roundPathnameOf = (round: number, pathname: string): string =>
	round === 0 ? pathname : `${roundDirectory}/${round}/${pathname}`;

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

const terminalStateList: PrState[] = [PrState.merged, PrState.closed];

const isTerminal = (view: PrView | undefined): boolean =>
	view !== undefined && terminalStateList.includes(view.state);

const placeOf = async (
	directory: string,
	execution: Execution,
): Promise<ExecutionPlace> => {
	const root = join(directory, executionDirectory, execution.id);
	const place = {
		root,
		work: join(root, "work"),
		output: join(root, "output"),
		session: join(root, "session"),
		evidence: join(root, "evidence"),
	};
	for (const path of [
		place.work,
		place.output,
		place.session,
		place.evidence,
	]) {
		await mkdir(path, { recursive: true });
	}
	return place;
};

const isSentBack = (error: KanthordError): boolean =>
	error.code.startsWith(outputScope) &&
	error.code !== OutputErrorCode.fileMalformedPathname;

const isOutputError = (error: unknown): boolean =>
	(error instanceof OutputFileError ||
		(error instanceof AggregateError && error.errors.length > 0)) &&
	errorListOf(error).every(isSentBack);

const settleOf = (output: CoderOutput): Settle => ({ output, errorList: [] });

const outputErrorOf = (error: unknown): Settle => {
	if (!isOutputError(error)) {
		throw error;
	}
	return { output: undefined, errorList: errorListOf(error) };
};

const incorrectOf = (errorList: KanthordError[]): KanthordError =>
	new OutputFileError(OutputErrorCode.verdictIncorrect, {
		cause: new AggregateError(errorList, OutputErrorCode.verdictIncorrect),
		detail: { code: errorList.map((item) => item.code) },
	});

const stateErrorOf = (state: State): KanthordError =>
	state.reason === undefined
		? new ClientError(ClientErrorCode.directoryUncommitted, {
				detail: {
					file: state.leftList.map((left) => left.path),
					file_count: state.leftCount,
				},
			})
		: new ClientError(ClientErrorCode.directoryUnreadable, {
				detail: { reason: state.reason },
			});

const requireStateCheck = (kind: StateKind): StateCheck => {
	const check = stateCheckByKind.get(kind);
	if (check === undefined) {
		throw new Error(`no state check of the kind ${kind}`);
	}
	return check;
};

const outputTextOf = (output: CoderOutput): string =>
	[
		"---",
		"version: 1",
		"---",
		"",
		...outputColumnByHeading.flatMap(([heading, column]) => {
			const text = output[column];
			return typeof text === "string"
				? [`## ${heading}`, "", text, ""]
				: [`## ${heading}`, ""];
		}),
	].join("\n");

const cutLineOf = (count: number): string =>
	count === 0
		? ""
		: `[kanthord] the first ${count} bytes of the output are cut.\n`;

const skippedOf = (error: unknown): undefined => {
	const isNotExecuting =
		error instanceof MissionError &&
		error.code === MissionErrorCode.taskNotExecuting;
	if (!isNotExecuting) {
		throw error;
	}
	return undefined;
};

class StopSignal extends Error {}

const ignore = (): undefined => undefined;

const lostErrorOf = (attempt: Attempt): MissionError =>
	new MissionError(MissionErrorCode.executionHeartbeatLost, {
		detail:
			attempt.heartbeatAt === undefined
				? { started_at: attempt.execution.started_at }
				: { heartbeat_at: attempt.heartbeatAt },
	});

const stopErrorOf = (attempt: Attempt, heartbeat: Heartbeat): KanthordError =>
	heartbeat.status === TaskStatus.paused
		? new ClientError(ClientErrorCode.taskPaused)
		: new MissionError(MissionErrorCode.taskNotExecuting, {
				detail: { task: attempt.task.id, status: heartbeat.status },
			});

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

const hostRepositoryOfTask = (task: Task): string | undefined => {
	const externalMap = task.externals ?? {};
	const external = Object.hasOwn(externalMap, githubRepositoryKey)
		? externalMap[githubRepositoryKey]
		: undefined;
	return external === undefined ? undefined : hostRepositoryOf(external);
};

export class CoderWorker {
	readonly #params: CoderWorkerParams;
	#stopReason: KanthordError | undefined;
	#current: Attempt | undefined;

	constructor(params: CoderWorkerParams) {
		z.parse(CoderWorkerParams, params);
		this.#params = params;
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
		const attempt: Attempt = {
			task,
			execution,
			kind,
			place,
			commit: "",
			branch: "",
			prepared: undefined,
			pr: undefined,
			platform: undefined,
			agent: undefined,
			output: undefined,
			abort: new AbortController(),
			isStopped: false,
			reason: undefined,
			lost: undefined,
			isSilent: false,
			heartbeatAt: undefined,
			inbox: new Inbox(),
			keeping: Promise.resolve(),
			alone: new Limit(1),
			round: 0,
			resultList: [],
			prView: undefined,
			pushed: undefined,
			outputRound: undefined,
			closing: Closing.open,
		};
		const pulse = new Pulse({
			execution: {
				heartbeat: (input) => this.#heartbeatAlone(attempt, input),
			},
			executionId: execution.id,
		});
		this.#current = attempt;
		if (this.#stopReason !== undefined) {
			this.#stopAttempt(attempt, this.#stopReason);
		}
		void this.#listen(attempt, pulse).catch(ignore);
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
		await this.#addUndelivered(attempt);
		await this.#addOutput(attempt);
		await this.#addError(attempt, error);
		await this.#params.mission.execution.close({
			executionId: attempt.execution.id,
			error: attempt.reason ?? this.#codeOf(error),
		});
		return this.#closed(attempt, Closing.closed);
	}

	async #heartbeatAlone(
		attempt: Attempt,
		input: HeartbeatInput,
	): Promise<Heartbeat> {
		using _slot = await attempt.alone.take();
		return await this.#params.mission.execution.heartbeat(input);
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
		await this.#addOutput(attempt);
		return this.#params.mission.execution
			.close({ executionId: attempt.execution.id })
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
		await this.#addUndelivered(attempt);
		await mission.execution
			.close({
				executionId: attempt.execution.id,
				error: attempt.reason ?? lostErrorOf(attempt),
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
		this.#keepList(attempt, attempt.inbox.add(heartbeat.message));
		if (heartbeat.status !== TaskStatus.executing) {
			this.#stopAttempt(attempt, stopErrorOf(attempt, heartbeat));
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

	#requireGoing(attempt: Attempt): void {
		if (attempt.isStopped) {
			throw new StopSignal();
		}
	}

	async #open(task: Task, kind: PlatformKind): Promise<Execution | undefined> {
		try {
			return await this.#params.mission.execution.open({
				taskId: task.id,
				platform: kind,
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
		this.#requireGoing(attempt);
		attempt.branch = branchOf(attempt.task, this.#params.repositoryConfig);
		await this.#params.repository.requireBranch(attempt.branch);
		this.#requireGoing(attempt);
		const prepared = await this.#params.repository.prepare(
			attempt.task.bindings?.repository,
			attempt.abort.signal,
		);
		this.#requireGoing(attempt);
		const platform = this.#params.factory.create(attempt.kind, {
			name: nameOf(attempt.execution),
			repository: { copy: prepared.copy, commit: prepared.commit },
			directory: attempt.place.work,
			output: attempt.place.output,
			session: attempt.place.session,
		});
		attempt.platform = platform;
		attempt.prepared = prepared;
		attempt.commit = prepared.commit;
		await platform.start();
		this.#requireGoing(attempt);
		const agent = platform.agent({ output: coderOutputDefinition });
		attempt.agent = agent;
		await agent.start();
		const event = createWriteStream(join(attempt.place.root, eventFile));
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
			const error = await this.#pass(attempt, { guard, prompt }).then(
				ignore,
				workErrorOf,
			);
			this.#requireGoing(attempt);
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
		this.#requireGoing(attempt);
	}

	async #roundPromptOf(attempt: Attempt): Promise<string> {
		await this.#viewPr(attempt);
		const message = attempt.inbox.takeFirst();
		this.#keepList(attempt, message === undefined ? [] : [message]);
		attempt.round += 1;
		return roundPromptOf({
			message: message?.text ?? "",
			verification: attempt.task.verification,
			resultList: attempt.resultList,
			pr: attempt.prView,
		});
	}

	async #viewPr(attempt: Attempt): Promise<void> {
		const host = this.#params.gitHostMap.get(GitHostKind.github);
		if (attempt.pr === undefined || host === undefined) {
			return;
		}
		this.#requireGoing(attempt);
		attempt.prView = await host.view({ link: attempt.pr });
	}

	async #pass(attempt: Attempt, params: TurnParams): Promise<void> {
		const guard = params.guard;
		const state = await this.#guard(attempt, params);
		attempt.resultList = [];
		for (const [position, command] of attempt.task.verification.entries()) {
			if (attempt.inbox.isWaiting) {
				return;
			}
			this.#requireGoing(attempt);
			const exitCode = await this.#verify(attempt, {
				command,
				number: position + 1,
			});
			attempt.resultList.push({ command, exitCode });
		}
		if (attempt.inbox.isWaiting) {
			return;
		}
		await this.#publish(attempt, {
			platform: guard.platform,
			prepared: guard.prepared,
			state,
			isPassed: attempt.resultList.every((result) => result.exitCode === 0),
		});
	}

	async #publish(attempt: Attempt, step: PublishStep): Promise<void> {
		const clean = step.state.clean;
		const output = attempt.output;
		const isPublished =
			step.isPassed &&
			clean !== undefined &&
			output !== undefined &&
			clean.commit !== attempt.commit &&
			clean.commit !== attempt.pushed;
		if (!isPublished) {
			return;
		}
		await this.#viewPr(attempt);
		const view = attempt.prView;
		if (view !== undefined && isTerminal(view)) {
			throw new GitHostError(GitHostErrorCode.prTerminal, {
				detail: { link: view.link, state: view.state },
			});
		}
		const body = prBodyOf({
			output,
			verification: attempt.task.verification,
			taskId: attempt.task.id,
			executionId: attempt.execution.id,
		});
		this.#requireGoing(attempt);
		const bundle = join(attempt.place.root, bundleFile);
		await writeFile(
			bundle,
			await bundleOf(step.platform, { clean, position: attempt.commit }),
		);
		this.#requireGoing(attempt);
		const published = await this.#params.repository.publish({
			copy: step.prepared.copy,
			bundle,
			position: step.prepared.position,
			positionCommit: attempt.commit,
			commit: clean.commit,
			executionId: attempt.execution.id,
			taskId: attempt.task.id,
			branch: attempt.branch,
			identity: this.#params.identity,
			signal: attempt.abort.signal,
		});
		attempt.pushed = clean.commit;
		const repository = hostRepositoryOfTask(attempt.task);
		const host = this.#params.gitHostMap.get(GitHostKind.github);
		if (repository === undefined || host === undefined) {
			return;
		}
		this.#requireGoing(attempt);
		const pr = await host.pr({
			repository,
			base: published.base,
			head: attempt.branch,
			title: attempt.task.name,
			body,
		});
		const isNew = pr.link !== attempt.pr;
		attempt.pr = pr.link;
		if (isNew) {
			await this.#params.mission.evidence.add({
				executionId: attempt.execution.id,
				name: prEvidenceName,
				link: pr.link,
			});
		}
	}

	async #guard(attempt: Attempt, params: TurnParams): Promise<State> {
		const guard = params.guard;
		const count: SendBackCount = { output: 0, state: 0 };
		const check = requireStateCheck(stateKind);
		let prompt = params.prompt;
		for (;;) {
			this.#requireGoing(attempt);
			const settle = await this.#settle(attempt, { guard, prompt });
			attempt.output = settle.output;
			if (settle.output === undefined && count.output >= OUTPUT_CHECK_LIMIT) {
				throw incorrectOf(settle.errorList);
			}
			if (settle.output === undefined) {
				count.output += 1;
				prompt = outputSendBackOf(settle.errorList);
				continue;
			}
			const code = verdictErrorCodeByVerdict.get(settle.output.verdict);
			if (code !== undefined) {
				throw new OutputFileError(code);
			}
			const state = await check(guard.platform, attempt.commit);
			if (isClean(state)) {
				return state;
			}
			if (count.state >= STATE_CHECK_LIMIT_GIT) {
				throw stateErrorOf(state);
			}
			count.state += 1;
			prompt = stateSendBackOf(state, attempt.commit);
		}
	}

	async #settle(attempt: Attempt, params: TurnParams): Promise<Settle> {
		const message = new PassThrough();
		const watch = settleWatchOf({ file: params.guard.event });
		void watch.settled.then(() => attempt.inbox.close());
		this.#keepList(attempt, attempt.inbox.open(message));
		try {
			return await params.guard.agent
				.run({
					prompt: params.prompt,
					output: outputPathname,
					llm: this.#params.llm,
					event: watch.file,
					message,
				})
				.then(settleOf, outputErrorOf);
		} finally {
			attempt.inbox.close();
		}
	}

	async #verify(attempt: Attempt, step: VerificationStep): Promise<number> {
		const platform = attempt.platform;
		if (platform === undefined) {
			throw new Error("the verification ran with no platform");
		}
		const result = await platform.run(`${joinedOutputLine}\n${step.command}`);
		const text = `${cutLineOf(result.cutByteCount)}${result.stdout}${result.stderr}`;
		const pathname = roundPathnameOf(
			attempt.round,
			`${verificationDirectory}/${step.number}.txt`,
		);
		const source = join(attempt.place.evidence, pathname);
		if (text !== "") {
			await mkdir(dirname(source), { recursive: true });
			await writeFile(source, text);
		}
		await this.#params.mission.evidence.add({
			executionId: attempt.execution.id,
			name: step.command,
			verification: {
				command: step.command,
				exit_code: result.exitCode,
				duration_ms: result.durationMs,
				round: attempt.round,
			},
			file: text === "" ? undefined : { source, pathname },
		});
		return result.exitCode;
	}

	#keepList(attempt: Attempt, messageList: Message[]): void {
		for (const message of messageList) {
			attempt.keeping = attempt.keeping
				.then(() =>
					this.#addMessage(attempt, { name: messageEvidenceName, message }),
				)
				.catch(ignore);
		}
	}

	async #addUndelivered(attempt: Attempt): Promise<void> {
		for (const message of attempt.inbox.stop()) {
			await this.#addMessage(attempt, {
				name: undeliveredEvidenceName,
				message,
			}).catch(ignore);
		}
	}

	async #addMessage(attempt: Attempt, kept: KeptFile): Promise<void> {
		const pathname = `${messageDirectory}/${kept.message.id}.txt`;
		const source = join(attempt.place.evidence, pathname);
		await mkdir(dirname(source), { recursive: true });
		await writeFile(source, kept.message.text);
		await this.#params.mission.evidence.add({
			executionId: attempt.execution.id,
			name: kept.name,
			file: { source, pathname },
		});
	}

	async #addOutput(attempt: Attempt): Promise<void> {
		if (attempt.output === undefined || attempt.outputRound === attempt.round) {
			return;
		}
		attempt.outputRound = attempt.round;
		const pathname = roundPathnameOf(attempt.round, outputPathname);
		const source = join(attempt.place.evidence, pathname);
		await mkdir(dirname(source), { recursive: true });
		await writeFile(source, outputTextOf(attempt.output));
		await this.#params.mission.evidence.add({
			executionId: attempt.execution.id,
			name: outputEvidenceName,
			file: { source, pathname },
		});
	}

	async #addError(attempt: Attempt, error: unknown): Promise<void> {
		if (
			attempt.isStopped ||
			error === undefined ||
			error instanceof KanthordError
		) {
			return;
		}
		const source = join(attempt.place.evidence, errorFile);
		await writeFile(
			source,
			error instanceof Error ? (error.stack ?? String(error)) : String(error),
		);
		await this.#params.mission.evidence.add({
			executionId: attempt.execution.id,
			name: errorEvidenceName,
			file: { source, pathname: errorFile },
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
