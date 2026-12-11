import { createWriteStream, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Writable } from "node:stream";
import { finished } from "node:stream/promises";
import { errorListOf, KanthordError } from "@kanthord/contracts/src/error.ts";
import {
	ClientError,
	ClientErrorCode,
} from "@kanthord/contracts/src/v1/client.ts";
import type { Execution } from "@kanthord/contracts/src/v1/execution.ts";
import type { Selector } from "@kanthord/contracts/src/v1/label.ts";
import {
	type Mission,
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
import type {
	Agent,
	Llm,
	Platform,
	PlatformFactory,
	PlatformKind,
} from "@kanthord/contracts/src/v1/platform.ts";
import type { Task } from "@kanthord/contracts/src/v1/task.ts";
import { OUTPUT_CHECK_LIMIT, STATE_CHECK_LIMIT_GIT } from "../constant.ts";
import type { RepositoryStore } from "../repository.ts";
import {
	outputPathname,
	outputSendBackOf,
	promptOf,
	stateSendBackOf,
} from "./prompt.ts";
import {
	isClean,
	type State,
	type StateCheck,
	StateKind,
	stateCheckByKind,
} from "./state.ts";

export interface CoderWorkerParams {
	selector: Selector;
	mission: Mission;
	factory: PlatformFactory;
	repository: RepositoryStore;
	llm: Llm;
	directory: string;
}

export interface ExecutionLine {
	taskId: string;
	executionId: string;
	outcome: Outcome;
}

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
	platform: Omit<Platform, "read"> | undefined;
	agent: Agent<CoderOutput> | undefined;
	output: CoderOutput | undefined;
}

interface Settle {
	output: CoderOutput | undefined;
	errorList: KanthordError[];
}

interface Guard {
	agent: Agent<CoderOutput>;
	platform: Omit<Platform, "read">;
	event: Writable;
}

interface SendBackCount {
	output: number;
	state: number;
}

const executionDirectory = "execution";
const eventFile = "event.jsonl";
const verificationDirectory = "verification";
const outputEvidenceName = "Agent output";
const errorEvidenceName = "Worker error";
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

const placeOf = (directory: string, execution: Execution): ExecutionPlace => {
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
		mkdirSync(path, { recursive: true });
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

const executionErrorOf = (error: unknown): unknown => {
	if (error instanceof MissionError) {
		throw error;
	}
	return error;
};

export class CoderWorker {
	readonly #params: CoderWorkerParams;

	constructor(params: CoderWorkerParams) {
		this.#params = params;
	}

	async ready(): Promise<PlatformKind> {
		return this.#params.factory.ready();
	}

	async run(kind: PlatformKind): Promise<WorkerResult> {
		const mission = this.#params.mission;
		const task = await mission.acquire(this.#params.selector);
		if (task === undefined) {
			return { isAcquired: false, line: undefined };
		}
		const execution = await this.#open(task, kind);
		if (execution === undefined) {
			return { isAcquired: true, line: undefined };
		}
		const attempt: Attempt = {
			task,
			execution,
			kind,
			place: placeOf(this.#params.directory, execution),
			commit: "",
			platform: undefined,
			agent: undefined,
			output: undefined,
		};
		const error = await this.#attempt(attempt);
		await this.#addOutput(attempt);
		await this.#addError(attempt, error);
		await mission.execution.close({
			executionId: execution.id,
			error: this.#codeOf(error),
		});
		const outcome = await mission.release({ taskId: task.id });
		return {
			isAcquired: true,
			line: { taskId: task.id, executionId: execution.id, outcome },
		};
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
			return executionErrorOf(error);
		} finally {
			await attempt.agent?.stop();
			await attempt.platform?.stop();
		}
	}

	async #work(attempt: Attempt): Promise<void> {
		const prepared = await this.#params.repository.prepare(
			attempt.task.bindings?.repository,
		);
		const platform = this.#params.factory.create(attempt.kind, {
			name: nameOf(attempt.execution),
			repository: prepared,
			directory: attempt.place.work,
			output: attempt.place.output,
			session: attempt.place.session,
		});
		attempt.platform = platform;
		attempt.commit = prepared.commit;
		await platform.start();
		const agent = platform.agent({ output: coderOutputDefinition });
		attempt.agent = agent;
		await agent.start();
		const event = createWriteStream(join(attempt.place.root, eventFile));
		try {
			await this.#guard(attempt, { agent, platform, event });
		} finally {
			event.end();
			await finished(event);
		}
		for (const [position, command] of attempt.task.verification.entries()) {
			await this.#verify(attempt, { command, number: position + 1 });
		}
	}

	async #guard(attempt: Attempt, guard: Guard): Promise<void> {
		const count: SendBackCount = { output: 0, state: 0 };
		const check = requireStateCheck(stateKind);
		let prompt = promptOf(attempt.task);
		for (;;) {
			const settle = await this.#settle(guard, prompt);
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
				return;
			}
			if (count.state >= STATE_CHECK_LIMIT_GIT) {
				throw stateErrorOf(state);
			}
			count.state += 1;
			prompt = stateSendBackOf(state, attempt.commit);
		}
	}

	#settle(guard: Guard, prompt: string): Promise<Settle> {
		return guard.agent
			.run({
				prompt,
				output: outputPathname,
				llm: this.#params.llm,
				event: guard.event,
			})
			.then(settleOf, outputErrorOf);
	}

	async #verify(attempt: Attempt, step: VerificationStep): Promise<void> {
		const platform = attempt.platform;
		if (platform === undefined) {
			return;
		}
		const result = await platform.run(`${joinedOutputLine}\n${step.command}`);
		const text = `${cutLineOf(result.cutByteCount)}${result.stdout}${result.stderr}`;
		const pathname = `${verificationDirectory}/${step.number}.txt`;
		const source = join(attempt.place.evidence, pathname);
		if (text !== "") {
			mkdirSync(join(attempt.place.evidence, verificationDirectory), {
				recursive: true,
			});
			writeFileSync(source, text);
		}
		await this.#params.mission.evidence.add({
			executionId: attempt.execution.id,
			name: step.command,
			verification: {
				command: step.command,
				exit_code: result.exitCode,
				duration_ms: result.durationMs,
			},
			file: text === "" ? undefined : { source, pathname },
		});
	}

	async #addOutput(attempt: Attempt): Promise<void> {
		if (attempt.output === undefined) {
			return;
		}
		const source = join(attempt.place.evidence, outputPathname);
		writeFileSync(source, outputTextOf(attempt.output));
		await this.#params.mission.evidence.add({
			executionId: attempt.execution.id,
			name: outputEvidenceName,
			file: { source, pathname: outputPathname },
		});
	}

	async #addError(attempt: Attempt, error: unknown): Promise<void> {
		if (error === undefined || error instanceof KanthordError) {
			return;
		}
		const source = join(attempt.place.evidence, errorFile);
		writeFileSync(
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
