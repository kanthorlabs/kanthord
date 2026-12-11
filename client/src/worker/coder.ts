import { createWriteStream, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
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
	Llm,
	Platform,
	PlatformFactory,
	PlatformKind,
} from "@kanthord/contracts/src/v1/platform.ts";
import type { Task } from "@kanthord/contracts/src/v1/task.ts";
import type { RepositoryStore } from "../repository.ts";
import { outputPathname, promptOf } from "./prompt.ts";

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
	platform: Omit<Platform, "read"> | undefined;
	output: CoderOutput | undefined;
}

const executionDirectory = "execution";
const eventFile = "event.jsonl";
const verificationDirectory = "verification";
const outputEvidenceName = "Agent output";
const errorEvidenceName = "Worker error";
const errorFile = "error.txt";
const joinedOutputLine = "exec 2>&1";
const outputScope = "error.output.";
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

const isOutputError = (error: unknown): boolean =>
	error instanceof OutputFileError ||
	(error instanceof AggregateError &&
		errorListOf(error).every((item) => item.code.startsWith(outputScope)));

const incorrectOf = (error: unknown): KanthordError =>
	new OutputFileError(OutputErrorCode.verdictIncorrect, {
		cause: error,
		detail: { code: errorListOf(error).map((item) => item.code) },
	});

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
			platform: undefined,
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
		await platform.start();
		attempt.output = await this.#runAgent(attempt, platform);
		const code = verdictErrorCodeByVerdict.get(attempt.output.verdict);
		if (code !== undefined) {
			throw new OutputFileError(code);
		}
		for (const [position, command] of attempt.task.verification.entries()) {
			await this.#verify(attempt, { command, number: position + 1 });
		}
	}

	async #runAgent(
		attempt: Attempt,
		platform: Omit<Platform, "read">,
	): Promise<CoderOutput> {
		const agent = platform.agent({ output: coderOutputDefinition });
		const event = createWriteStream(join(attempt.place.root, eventFile));
		try {
			return await agent.run({
				prompt: promptOf(attempt.task),
				output: outputPathname,
				llm: this.#params.llm,
				event,
			});
		} catch (error) {
			throw isOutputError(error) ? incorrectOf(error) : error;
		} finally {
			event.end();
			await finished(event);
		}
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
