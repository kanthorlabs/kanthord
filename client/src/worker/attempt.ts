import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import type { KanthordError } from "@kanthord/contracts/src/error.ts";
import { Limit } from "@kanthord/contracts/src/parallel.ts";
import { Execution } from "@kanthord/contracts/src/v1/execution.ts";
import type { PrView } from "@kanthord/contracts/src/v1/git-host.ts";
import type { CoderOutput } from "@kanthord/contracts/src/v1/output.ts";
import {
	type Agent,
	type Platform,
	PlatformKind,
} from "@kanthord/contracts/src/v1/platform.ts";
import { Task } from "@kanthord/contracts/src/v1/task.ts";
import { z } from "zod";
import type { PreparedRepository } from "../repository.ts";
import { Inbox } from "./inbox.ts";
import type { VerificationResult } from "./prompt.ts";

const ExecutionPlace = z.object({
	root: z.string(),
	work: z.string(),
	output: z.string(),
	session: z.string(),
	evidence: z.string(),
});
export type ExecutionPlace = z.infer<typeof ExecutionPlace>;

export const Closing = {
	open: "open",
	closed: "closed",
	judged: "judged",
} as const;
export type Closing = (typeof Closing)[keyof typeof Closing];

const executionDirectory = "execution";

export const placeOf = async (
	directory: string,
	execution: Execution,
): Promise<ExecutionPlace> => {
	const root = join(
		z.parse(z.string(), directory),
		executionDirectory,
		z.parse(Execution, execution).id,
	);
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

const roundDirectory = "round";

const roundPathnameOf = (round: number, pathname: string): string =>
	round === 0 ? pathname : `${roundDirectory}/${round}/${pathname}`;

export class StopSignal extends Error {}

const AttemptParams = z.object({
	task: Task,
	execution: Execution,
	kind: z.enum(PlatformKind),
	place: ExecutionPlace,
});
export type AttemptParams = z.infer<typeof AttemptParams>;

export class Attempt {
	readonly task: Task;
	readonly execution: Execution;
	readonly kind: PlatformKind;
	readonly place: ExecutionPlace;
	commit = "";
	branch = "";
	prepared: PreparedRepository | undefined;
	pr: string | undefined;
	platform: Platform | undefined;
	agent: Agent<CoderOutput> | undefined;
	output: CoderOutput | undefined;
	readonly abort = new AbortController();
	isStopped = false;
	reason: KanthordError | undefined;
	lost: Execution | undefined;
	isSilent = false;
	heartbeatAt: number | undefined;
	readonly inbox = new Inbox();
	keeping: Promise<void> = Promise.resolve();
	readonly alone = new Limit(1);
	round = 0;
	resultList: VerificationResult[] = [];
	prView: PrView | undefined;
	pushed: string | undefined;
	outputRound: number | undefined;
	closing: Closing = Closing.open;

	constructor(params: AttemptParams) {
		z.parse(AttemptParams, params);
		this.task = params.task;
		this.execution = params.execution;
		this.kind = params.kind;
		this.place = params.place;
	}

	requireGoing(): void {
		if (this.isStopped) {
			throw new StopSignal();
		}
	}

	pathnameOf(pathname: string): string {
		return roundPathnameOf(this.round, z.parse(z.string(), pathname));
	}
}

export const AttemptShape = z.instanceof(Attempt);
