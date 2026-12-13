import { z } from "zod";
import { RecordValueError, StatusMoveError } from "./error.ts";
import type { Outcome } from "./outcome.ts";
import { emptyColumnListOf, Task, TaskStatus } from "./task.ts";

export const LastExecution = {
	none: "none",
	running: "running",
	completed: "completed",
	blocked: "blocked",
} as const;
export type LastExecution = (typeof LastExecution)[keyof typeof LastExecution];

export const Mover = {
	giver: "giver",
	worker: "worker",
} as const;
export type Mover = (typeof Mover)[keyof typeof Mover];

interface Move {
	from: TaskStatus;
	to: TaskStatus;
	mover: Mover;
}

export interface MoveParams {
	from: TaskStatus;
	to: TaskStatus;
	lastExecution: LastExecution;
	mover: Mover;
	task: Task;
}

interface Condition {
	reason: string;
	isKept: (move: MoveParams) => boolean;
}

const discardedFromList: TaskStatus[] = [
	TaskStatus.pending,
	TaskStatus.available,
	TaskStatus.paused,
	TaskStatus.blocked,
];

const moveList: Move[] = [
	{ from: TaskStatus.pending, to: TaskStatus.available, mover: Mover.giver },
	{ from: TaskStatus.available, to: TaskStatus.executing, mover: Mover.worker },
	{ from: TaskStatus.executing, to: TaskStatus.completed, mover: Mover.worker },
	{ from: TaskStatus.executing, to: TaskStatus.blocked, mover: Mover.worker },
	{ from: TaskStatus.executing, to: TaskStatus.paused, mover: Mover.giver },
	{ from: TaskStatus.paused, to: TaskStatus.completed, mover: Mover.worker },
	{ from: TaskStatus.blocked, to: TaskStatus.available, mover: Mover.giver },
	{ from: TaskStatus.available, to: TaskStatus.paused, mover: Mover.giver },
	{ from: TaskStatus.paused, to: TaskStatus.available, mover: Mover.giver },
	...discardedFromList.map((from) => ({
		from,
		to: TaskStatus.discarded,
		mover: Mover.giver,
	})),
];

const statusListByLastExecution: Record<LastExecution, TaskStatus[]> = {
	none: [
		TaskStatus.pending,
		TaskStatus.available,
		TaskStatus.paused,
		TaskStatus.discarded,
		TaskStatus.executing,
	],
	running: [TaskStatus.executing, TaskStatus.paused],
	completed: [TaskStatus.executing, TaskStatus.completed, TaskStatus.paused],
	blocked: [
		TaskStatus.executing,
		TaskStatus.blocked,
		TaskStatus.available,
		TaskStatus.paused,
		TaskStatus.discarded,
	],
};

const Status = z.literal(Object.values(TaskStatus));

const Row = z.literal(Object.values(LastExecution));

const isBlockedBeforeLast = (outcomeList: (Outcome | undefined)[]): boolean =>
	outcomeList.slice(0, -1).every((outcome) => outcome === TaskStatus.blocked);

const OutcomeList = z
	.array(z.literal([TaskStatus.completed, TaskStatus.blocked]).optional())
	.refine(isBlockedBeforeLast);

const Params = z.strictObject({
	from: Status,
	to: Status,
	lastExecution: Row,
	mover: z.literal(Object.values(Mover)),
	task: Task,
});

export const lastExecutionOf = (
	outcomeList: (Outcome | undefined)[],
): LastExecution => {
	if (!OutcomeList.safeParse(outcomeList).success) {
		throw new RecordValueError("error.task.outcome.invalid");
	}
	if (outcomeList.length === 0) {
		return LastExecution.none;
	}
	const outcome = outcomeList.at(-1);
	if (outcome === undefined) {
		return LastExecution.running;
	}
	return outcome === TaskStatus.completed
		? LastExecution.completed
		: LastExecution.blocked;
};

export const isReachable = (
	status: TaskStatus,
	lastExecution: LastExecution,
): boolean =>
	Row.safeParse(lastExecution).success &&
	statusListByLastExecution[lastExecution].includes(status);

const emptyStatusList: TaskStatus[] = [
	TaskStatus.pending,
	TaskStatus.discarded,
];

export const isReady = (status: TaskStatus, task: Task): boolean =>
	emptyStatusList.includes(status) || emptyColumnListOf(task).length === 0;

const conditionList: Condition[] = [
	{
		reason: "not_ready",
		isKept: (move) =>
			isReady(move.from, move.task) && isReady(move.to, move.task),
	},
	{
		reason: "unreachable_start",
		isKept: (move) => isReachable(move.from, move.lastExecution),
	},
	{
		reason: "unreachable",
		isKept: (move) => isReachable(move.to, move.lastExecution),
	},
];

const checked = (params: MoveParams): MoveParams => {
	const parsed = Params.safeParse(params);
	if (!parsed.success) {
		throw new StatusMoveError("error.task.move.invalid", {
			detail: {
				path: parsed.error.issues.map((issue) => issue.path.join(".")),
			},
		});
	}
	return parsed.data;
};

export const moveStatus = (input: MoveParams): TaskStatus => {
	const params = checked(input);
	const detail = {
		from: params.from,
		to: params.to,
		last_execution: params.lastExecution,
		mover: params.mover,
		task: params.task.id,
	};
	const move = moveList.find(
		(candidate) => candidate.from === params.from && candidate.to === params.to,
	);
	if (move === undefined) {
		throw new StatusMoveError("error.task.move.unknown", { detail });
	}
	if (move.mover !== params.mover) {
		throw new StatusMoveError("error.task.move.other_mover", { detail });
	}
	const broken = conditionList.find((condition) => !condition.isKept(params));
	if (broken !== undefined) {
		throw new StatusMoveError(`error.task.move.${broken.reason}`, { detail });
	}
	return params.to;
};
