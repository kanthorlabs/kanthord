import assert from "node:assert/strict";
import { test } from "node:test";
import { errorListOf } from "../error.ts";
import { StatusMoveError } from "./error.ts";
import * as statusModule from "./status.ts";
import {
	isReachable,
	LastExecution,
	lastExecutionOf,
	type MoveParams,
	Mover,
	moveStatus,
} from "./status.ts";
import { TaskStatus } from "./task.ts";

interface Origin {
	status: TaskStatus;
	lastExecution: LastExecution;
	isDraft: boolean;
}

interface State extends Origin {
	isAfterCompleted: boolean;
}

type CanStart = (state: State) => boolean;

const statusList = Object.values(TaskStatus);
const lastExecutionList = Object.values(LastExecution);
const moverList = Object.values(Mover);
const acceptedCode = "accepted";

const pairListByLastExecution: Record<LastExecution, string[]> = {
	none: ["pending", "available", "paused", "discarded", "executing"],
	running: ["executing", "paused"],
	completed: ["executing", "completed", "paused"],
	blocked: ["executing", "blocked", "available", "paused", "discarded"],
};
const pairList = Object.entries(pairListByLastExecution)
	.flatMap(([lastExecution, nameList]) =>
		nameList.map((name) => `${lastExecution}/${name}`),
	)
	.sort();

const nameOf = (status: TaskStatus): string =>
	Object.entries(TaskStatus).find(([, value]) => value === status)?.[0] ?? "";

const codeOf = (params: MoveParams): string => {
	try {
		moveStatus(params);
		return acceptedCode;
	} catch (error) {
		assert.ok(error instanceof StatusMoveError);
		return error.code;
	}
};

const moveListFrom = (origin: Origin): MoveParams[] =>
	statusList.flatMap((to) =>
		moverList.map((mover) => ({
			from: origin.status,
			to,
			lastExecution: origin.lastExecution,
			mover,
			isDraft: origin.isDraft,
		})),
	);

const acceptedListOf = (lastExecution: LastExecution): string[] =>
	statusList
		.flatMap((status) =>
			moveListFrom({ status, lastExecution, isDraft: false }),
		)
		.filter((params) => codeOf(params) === acceptedCode)
		.map(
			(params) =>
				`${nameOf(params.from)} to ${nameOf(params.to)} by ${params.mover}`,
		)
		.sort();

const pairOf = (state: State): string =>
	`${state.lastExecution}/${nameOf(state.status)}`;

const keyOf = (state: State): string =>
	`${pairOf(state)}/${state.isAfterCompleted}/${state.isDraft}`;

const hasNoRunning = (state: State): boolean =>
	state.status === TaskStatus.executing &&
	state.lastExecution !== LastExecution.running;

const hasNoRunningAndNoCompleted: CanStart = (state) =>
	hasNoRunning(state) && state.lastExecution !== LastExecution.completed;

const nextListOf = (state: State, canStart: CanStart): State[] => {
	const movedList = moveListFrom(state)
		.filter((params) => codeOf(params) === acceptedCode)
		.map((params) => ({ ...state, status: params.to }));
	const filledList = state.isDraft ? [{ ...state, isDraft: false }] : [];
	const startedList = canStart(state)
		? [
				{
					...state,
					lastExecution: LastExecution.running,
					isAfterCompleted:
						state.isAfterCompleted ||
						state.lastExecution === LastExecution.completed,
				},
			]
		: [];
	const endedList =
		state.lastExecution === LastExecution.running
			? [
					{ ...state, lastExecution: LastExecution.completed },
					{ ...state, lastExecution: LastExecution.blocked },
				]
			: [];
	return [...movedList, ...filledList, ...startedList, ...endedList];
};

const walk = (stateList: State[], canStart: CanStart): State[] => {
	const stateByKey = new Map(
		[
			...stateList,
			...stateList.flatMap((state) => nextListOf(state, canStart)),
		].map((state) => [keyOf(state), state]),
	);
	return stateByKey.size === stateList.length
		? stateList
		: walk([...stateByKey.values()], canStart);
};

const start: State = {
	status: TaskStatus.pending,
	lastExecution: LastExecution.none,
	isAfterCompleted: false,
	isDraft: true,
};

test("happy case: a move of the table by its mover, to a pair that can be reached, returns the status after", () => {
	assert.equal(
		moveStatus({
			from: TaskStatus.available,
			to: TaskStatus.executing,
			lastExecution: LastExecution.none,
			mover: Mover.worker,
			isDraft: false,
		}),
		TaskStatus.executing,
	);
	assert.deepEqual(acceptedListOf(LastExecution.none), [
		"available to discarded by giver",
		"available to executing by worker",
		"available to paused by giver",
		"executing to paused by giver",
		"paused to available by giver",
		"paused to discarded by giver",
		"pending to available by giver",
		"pending to discarded by giver",
	]);
	assert.deepEqual(acceptedListOf(LastExecution.running), [
		"executing to paused by giver",
	]);
	assert.deepEqual(acceptedListOf(LastExecution.blocked), [
		"available to discarded by giver",
		"available to executing by worker",
		"available to paused by giver",
		"blocked to available by giver",
		"blocked to discarded by giver",
		"executing to blocked by worker",
		"executing to paused by giver",
		"paused to available by giver",
		"paused to discarded by giver",
	]);
});

test("edge case: refuses a move outside the table, a move of the other mover, a move of a draft, a move from or to a pair that cannot be reached, and a value outside the types", () => {
	const base = {
		from: TaskStatus.executing,
		to: TaskStatus.completed,
		lastExecution: LastExecution.completed,
		mover: Mover.worker,
		isDraft: false,
	};
	const pendingBase = {
		from: TaskStatus.pending,
		lastExecution: LastExecution.none,
		mover: Mover.giver,
		isDraft: true,
	};
	assert.equal(codeOf(base), acceptedCode);
	const codeByMove = {
		"a move that the table does not hold": codeOf({
			...base,
			to: TaskStatus.available,
		}),
		"a move to the same status": codeOf({ ...base, to: base.from }),
		"a move of the worker that the giver makes": codeOf({
			...base,
			mover: Mover.giver,
		}),
		"a move of the giver that the worker makes": codeOf({
			...base,
			to: TaskStatus.paused,
		}),
		"completed while the execution runs": codeOf({
			...base,
			lastExecution: LastExecution.running,
		}),
		"completed after an execution that ended as blocked": codeOf({
			...base,
			lastExecution: LastExecution.blocked,
		}),
		"completed with no execution": codeOf({
			...base,
			lastExecution: LastExecution.none,
		}),
		"blocked after an execution that ended as completed": codeOf({
			...base,
			to: TaskStatus.blocked,
		}),
		"a resume while the execution runs": codeOf({
			from: TaskStatus.paused,
			to: TaskStatus.available,
			lastExecution: LastExecution.running,
			mover: Mover.giver,
			isDraft: false,
		}),
		"a discard while the execution runs": codeOf({
			from: TaskStatus.paused,
			to: TaskStatus.discarded,
			lastExecution: LastExecution.running,
			mover: Mover.giver,
			isDraft: false,
		}),
		"a move from a pair that cannot be reached": codeOf({
			from: TaskStatus.blocked,
			to: TaskStatus.available,
			lastExecution: LastExecution.none,
			mover: Mover.giver,
			isDraft: false,
		}),
		"a draft that becomes available": codeOf({
			...pendingBase,
			to: TaskStatus.available,
		}),
		"a draft that is discarded": codeOf({
			...pendingBase,
			to: TaskStatus.discarded,
		}),
		"a draft with a status that a draft cannot have": codeOf({
			...pendingBase,
			from: TaskStatus.available,
			to: TaskStatus.paused,
		}),
		"a draft that is not said to be one or not": codeOf({
			...pendingBase,
			to: TaskStatus.available,
			isDraft: undefined as unknown as boolean,
		}),
		"a status outside the enum": codeOf({ ...base, from: 4 as TaskStatus }),
		"a mover outside the enum": codeOf({ ...base, mover: "agent" as Mover }),
	};
	assert.deepEqual(codeByMove, {
		"a move that the table does not hold": "error.task.move.unknown",
		"a move to the same status": "error.task.move.unknown",
		"a move of the worker that the giver makes": "error.task.move.other_mover",
		"a move of the giver that the worker makes": "error.task.move.other_mover",
		"completed while the execution runs": "error.task.move.unreachable",
		"completed after an execution that ended as blocked":
			"error.task.move.unreachable",
		"completed with no execution": "error.task.move.unreachable",
		"blocked after an execution that ended as completed":
			"error.task.move.unreachable",
		"a resume while the execution runs": "error.task.move.unreachable",
		"a discard while the execution runs": "error.task.move.unreachable",
		"a move from a pair that cannot be reached":
			"error.task.move.unreachable_start",
		"a draft that becomes available": "error.task.move.draft",
		"a draft that is discarded": "error.task.move.draft",
		"a draft with a status that a draft cannot have": "error.task.move.draft",
		"a draft that is not said to be one or not": "error.task.move.invalid",
		"a status outside the enum": "error.task.move.invalid",
		"a mover outside the enum": "error.task.move.invalid",
	});
});

test("edge case: refuses every move out of a terminal status, and after a completed execution accepts only the moves that lead to completed", () => {
	const terminalList = [TaskStatus.completed, TaskStatus.discarded];
	const codeList = terminalList.flatMap((from) =>
		lastExecutionList.flatMap((lastExecution) =>
			moveListFrom({ status: from, lastExecution, isDraft: false }).map(codeOf),
		),
	);
	assert.equal(
		codeList.length,
		terminalList.length *
			lastExecutionList.length *
			statusList.length *
			moverList.length,
	);
	assert.deepEqual([...new Set(codeList)], ["error.task.move.unknown"]);
	assert.deepEqual(acceptedListOf(LastExecution.completed), [
		"executing to completed by worker",
		"executing to paused by giver",
		"paused to completed by worker",
	]);
});

test("edge case: the module exports no list that a caller can change, and its two helpers check what a caller gives them", () => {
	assert.deepEqual(Object.values(statusModule).filter(Array.isArray), []);
	assert.deepEqual(
		[
			isReachable(TaskStatus.available, LastExecution.none),
			isReachable(9 as TaskStatus, LastExecution.none),
			isReachable(TaskStatus.available, "ended" as LastExecution),
			isReachable(TaskStatus.available, "constructor" as LastExecution),
		],
		[true, false, false, false],
	);
	assert.deepEqual(
		[
			lastExecutionOf([]),
			lastExecutionOf([TaskStatus.blocked, undefined]),
			lastExecutionOf([TaskStatus.blocked, TaskStatus.completed]),
			lastExecutionOf([TaskStatus.blocked, TaskStatus.blocked]),
		],
		["none", "running", "completed", "blocked"],
	);
	assert.throws(
		() => lastExecutionOf([TaskStatus.available as typeof TaskStatus.blocked]),
		(error) => errorListOf(error)[0]?.code === "error.task.outcome.invalid",
	);
});

test("edge case: a walk from a pending draft reaches each pair that validate accepts and no other, keeps a draft pending, and starts no execution after a completed one", () => {
	const stateList = walk([start], hasNoRunningAndNoCompleted);
	const reachedList = [
		...new Set(stateList.filter((state) => !state.isDraft).map(pairOf)),
	].sort();
	assert.deepEqual(stateList.filter((state) => state.isDraft).map(pairOf), [
		"none/pending",
	]);
	const reachableList = lastExecutionList
		.flatMap((lastExecution) =>
			statusList
				.filter((status) => isReachable(status, lastExecution))
				.map((status) => `${lastExecution}/${nameOf(status)}`),
		)
		.sort();
	assert.deepEqual(reachedList, pairList);
	assert.deepEqual(reachableList, pairList);
	assert.equal(pairList.length, 15);
	assert.deepEqual(
		stateList.filter((state) => state.isAfterCompleted),
		[],
	);
	const looseList = walk([start], hasNoRunning);
	assert.deepEqual([...new Set(looseList.map(pairOf))].sort(), pairList);
	assert.ok(looseList.some((state) => state.isAfterCompleted));
});
