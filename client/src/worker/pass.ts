import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { PassThrough, type Writable } from "node:stream";
import {
	errorListOf,
	type KanthordError,
} from "@kanthord/contracts/src/error.ts";
import { withMethod } from "@kanthord/contracts/src/method.ts";
import {
	ClientError,
	ClientErrorCode,
} from "@kanthord/contracts/src/v1/client.ts";
import {
	type GitHost,
	GitHostError,
	GitHostErrorCode,
	GitHostKind,
	PrState,
	type PrView,
} from "@kanthord/contracts/src/v1/git-host.ts";
import { GitIdentity } from "@kanthord/contracts/src/v1/git-identity.ts";
import { Mission } from "@kanthord/contracts/src/v1/mission.ts";
import {
	type CoderOutput,
	OutputErrorCode,
	OutputFileError,
	verdictErrorCodeByVerdict,
} from "@kanthord/contracts/src/v1/output.ts";
import {
	type Agent,
	Llm,
	Platform,
} from "@kanthord/contracts/src/v1/platform.ts";
import {
	RepositoryError,
	RepositoryErrorCode,
} from "@kanthord/contracts/src/v1/repository.ts";
import { z } from "zod";
import { OUTPUT_CHECK_LIMIT, STATE_CHECK_LIMIT_GIT } from "../constant.ts";
import { type PreparedRepository, RepositoryStore } from "../repository.ts";
import { type Attempt, AttemptShape } from "./attempt.ts";
import { prBodyOf } from "./body.ts";
import { bundleOf } from "./bundle.ts";
import { AttemptEvidence } from "./evidence.ts";
import { outputPathname, outputSendBackOf, stateSendBackOf } from "./prompt.ts";
import { settleWatchOf } from "./settle.ts";
import {
	isClean,
	type State,
	type StateCheck,
	StateKind,
	stateCheckByKind,
} from "./state.ts";
import { prRepositoryOf } from "./target.ts";

export const GitHostMap = z.custom<ReadonlyMap<GitHostKind, GitHost>>(
	(value) => value instanceof Map,
);

interface VerificationStep {
	command: string;
	number: number;
}

interface Settle {
	output: CoderOutput | undefined;
	errorList: KanthordError[];
}

export const Guard = z.object({
	agent: withMethod<Agent<CoderOutput>>(["run"]),
	platform: Platform,
	event: withMethod<Writable>(["write"]),
	prepared: z.object({
		copy: z.string(),
		commit: z.string(),
		position: z.string(),
	}),
});
export type Guard = z.infer<typeof Guard>;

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

const TurnParams = z.object({ guard: Guard, prompt: z.string() });
export type TurnParams = z.infer<typeof TurnParams>;

const verificationDirectory = "verification";
const prEvidenceName = "Pull request";
const bundleFile = "bundle";
const unpublishedBundleFile = "unpublished-change.bundle";
const joinedOutputLine = "exec 2>&1";
const outputScope = "error.output.";
const stateKind = StateKind.git;

const terminalStateList: PrState[] = [PrState.merged, PrState.closed];

const isTerminal = (view: PrView | undefined): boolean =>
	view !== undefined && terminalStateList.includes(view.state);

const isSentBack = (error: KanthordError): boolean =>
	error.code.startsWith(outputScope) &&
	error.code !== OutputErrorCode.fileMalformedPathname;

const isOutputError = (error: unknown): boolean =>
	(error instanceof OutputFileError ||
		(error instanceof AggregateError && error.errors.length > 0)) &&
	errorListOf(error).every(isSentBack);

const unkeptOf = (error: unknown): undefined => {
	const isBundleFailed =
		error instanceof RepositoryError &&
		error.code === RepositoryErrorCode.bundleFailed;
	if (!isBundleFailed) {
		throw error;
	}
	return undefined;
};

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

const cutLineOf = (count: number): string =>
	count === 0
		? ""
		: `[kanthord] the first ${count} bytes of the output are cut.\n`;

const CoderPassParams = z.object({
	mission: Mission,
	repository: RepositoryStore,
	llm: Llm,
	identity: GitIdentity,
	gitHostMap: GitHostMap,
});
export type CoderPassParams = z.infer<typeof CoderPassParams>;

export class CoderPass {
	readonly #params: CoderPassParams;
	readonly #evidence: AttemptEvidence;

	constructor(params: CoderPassParams) {
		z.parse(CoderPassParams, params);
		this.#params = params;
		this.#evidence = new AttemptEvidence(params.mission.evidence);
	}

	async run(attempt: Attempt, params: TurnParams): Promise<void> {
		z.parse(AttemptShape, attempt);
		z.parse(TurnParams, params);
		const guard = params.guard;
		const state = await this.#guard(attempt, params);
		attempt.resultList = [];
		for (const [position, command] of attempt.task.verification.entries()) {
			if (attempt.inbox.isWaiting) {
				return;
			}
			attempt.requireGoing();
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

	async viewPr(attempt: Attempt): Promise<void> {
		z.parse(AttemptShape, attempt);
		const host = this.#params.gitHostMap.get(GitHostKind.github);
		if (attempt.pr === undefined || host === undefined) {
			return;
		}
		attempt.requireGoing();
		attempt.prView = await host.view({ link: attempt.pr });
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
			await this.#keepUnpublished(attempt, step);
			return;
		}
		await this.viewPr(attempt);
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
		attempt.requireGoing();
		const bundle = join(attempt.place.root, bundleFile);
		await writeFile(
			bundle,
			await bundleOf(step.platform, { clean, position: attempt.commit }),
		);
		attempt.requireGoing();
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
		const repository = prRepositoryOf(attempt.task);
		const host = this.#params.gitHostMap.get(GitHostKind.github);
		if (repository === undefined || host === undefined) {
			return;
		}
		attempt.requireGoing();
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

	async #keepUnpublished(attempt: Attempt, step: PublishStep): Promise<void> {
		const clean = step.state.clean;
		const isCommitted =
			clean !== undefined &&
			clean.commit !== attempt.commit &&
			clean.commit !== attempt.pushed;
		if (!isCommitted) {
			return;
		}
		attempt.requireGoing();
		const bundle = await bundleOf(step.platform, {
			clean,
			position: attempt.commit,
		}).catch(unkeptOf);
		if (bundle !== undefined) {
			await writeFile(join(attempt.place.root, unpublishedBundleFile), bundle);
		}
	}

	async #guard(attempt: Attempt, params: TurnParams): Promise<State> {
		const guard = params.guard;
		const count: SendBackCount = { output: 0, state: 0 };
		const check = requireStateCheck(stateKind);
		let prompt = params.prompt;
		for (;;) {
			attempt.requireGoing();
			const settle = await this.#settle(attempt, { guard, prompt });
			attempt.output = settle.output;
			if (settle.output === undefined && count.output >= OUTPUT_CHECK_LIMIT) {
				throw incorrectOf(settle.errorList);
			}
			if (settle.output === undefined) {
				count.output += 1;
				attempt.correction.output += 1;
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
			attempt.correction.state += 1;
			prompt = stateSendBackOf(state, attempt.commit);
		}
	}

	async #settle(attempt: Attempt, params: TurnParams): Promise<Settle> {
		const message = new PassThrough();
		const watch = settleWatchOf({
			file: params.guard.event,
			reader: attempt.costLimit,
		});
		void watch.settled.then(() => attempt.inbox.close());
		this.#evidence.keepList(attempt, attempt.inbox.open(message));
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
		const pathname = attempt.pathnameOf(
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
}
