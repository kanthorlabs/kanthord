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
import { emptyColumnListOf, type Task, TaskStatus } from "./task.ts";

interface Origin {
	status: TaskStatus;
	lastExecution: LastExecution;
	task: Task;
}

interface State extends Origin {
	isAfterCompleted: boolean;
}

interface StartRule {
	isAfterCompletedAllowed: boolean;
}

const strictStart: StartRule = { isAfterCompletedAllowed: false };
const looseStart: StartRule = { isAfterCompletedAllowed: true };

const task: Task = {
	id: "task_01M981GB8RE1MZAT152CFPM7ZZ",
	name: "Add a health endpoint",
	verification: [],
	requirement: "Do it.",
	criterion: "Keep it small.",
};
const emptyTask: Task = { ...task, requirement: null, criterion: null };

const isEmpty = (candidate: Task): boolean =>
	emptyColumnListOf(candidate).length > 0;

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
			task: origin.task,
		})),
	);

const acceptedListOf = (lastExecution: LastExecution): string[] =>
	statusList
		.flatMap((status) => moveListFrom({ status, lastExecution, task }))
		.filter((params) => codeOf(params) === acceptedCode)
		.map(
			(params) =>
				`${nameOf(params.from)} to ${nameOf(params.to)} by ${params.mover}`,
		)
		.sort();

const pairOf = (state: State): string =>
	`${state.lastExecution}/${nameOf(state.status)}`;

const keyOf = (state: State): string =>
	`${pairOf(state)}/${state.isAfterCompleted}/${isEmpty(state.task)}`;

const hasNoRunning = (state: State): boolean =>
	state.status === TaskStatus.executing &&
	state.lastExecution !== LastExecution.running;

const canStart = (state: State, rule: StartRule): boolean =>
	hasNoRunning(state) &&
	(rule.isAfterCompletedAllowed ||
		state.lastExecution !== LastExecution.completed);

const nextListOf = (state: State, rule: StartRule): State[] => {
	const movedList = moveListFrom(state)
		.filter((params) => codeOf(params) === acceptedCode)
		.map((params) => ({ ...state, status: params.to }));
	const filledList = isEmpty(state.task) ? [{ ...state, task }] : [];
	const startedList = canStart(state, rule)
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

const walk = (stateList: State[], rule: StartRule): State[] => {
	const stateByKey = new Map(
		[
			...stateList,
			...stateList.flatMap((state) => nextListOf(state, rule)),
		].map((state) => [keyOf(state), state]),
	);
	return stateByKey.size === stateList.length
		? stateList
		: walk([...stateByKey.values()], rule);
};

const start: State = {
	status: TaskStatus.pending,
	lastExecution: LastExecution.none,
	isAfterCompleted: false,
	task: emptyTask,
};

test("happy case: a move of the table by its mover, to a pair that can be reached, returns the status after", () => {
	assert.equal(
		moveStatus({
			from: TaskStatus.available,
			to: TaskStatus.executing,
			lastExecution: LastExecution.none,
			mover: Mover.worker,
			task,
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

test("edge case: refuses a move outside the table, a move of the other mover, a move of a task that is not ready, a move from or to a pair that cannot be reached, and a value outside the types", () => {
	const base = {
		from: TaskStatus.executing,
		to: TaskStatus.completed,
		lastExecution: LastExecution.completed,
		mover: Mover.worker,
		task,
	};
	const pendingBase = {
		from: TaskStatus.pending,
		lastExecution: LastExecution.none,
		mover: Mover.giver,
		task: emptyTask,
	};
	assert.equal(codeOf(base), acceptedCode);
	assert.equal(
		codeOf({ ...pendingBase, to: TaskStatus.discarded }),
		acceptedCode,
	);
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
			task,
		}),
		"a discard while the execution runs": codeOf({
			from: TaskStatus.paused,
			to: TaskStatus.discarded,
			lastExecution: LastExecution.running,
			mover: Mover.giver,
			task,
		}),
		"a move from a pair that cannot be reached": codeOf({
			from: TaskStatus.blocked,
			to: TaskStatus.available,
			lastExecution: LastExecution.none,
			mover: Mover.giver,
			task,
		}),
		"a pending task with two empty sections that becomes available": codeOf({
			...pendingBase,
			to: TaskStatus.available,
		}),
		"a pending task with an empty criterion that becomes available": codeOf({
			...pendingBase,
			to: TaskStatus.available,
			task: { ...task, criterion: null },
		}),
		"an available task with two empty sections that is discarded": codeOf({
			...pendingBase,
			from: TaskStatus.available,
			to: TaskStatus.discarded,
		}),
		"an available task with two empty sections that is paused": codeOf({
			...pendingBase,
			from: TaskStatus.available,
			to: TaskStatus.paused,
		}),
		"a move with no task": codeOf({
			...pendingBase,
			to: TaskStatus.available,
			task: undefined as unknown as Task,
		}),
		"a move with a task that its schema refuses": codeOf({
			...pendingBase,
			to: TaskStatus.available,
			task: { ...task, id: "bad" },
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
		"a pending task with two empty sections that becomes available":
			"error.task.move.not_ready",
		"a pending task with an empty criterion that becomes available":
			"error.task.move.not_ready",
		"an available task with two empty sections that is discarded":
			"error.task.move.not_ready",
		"an available task with two empty sections that is paused":
			"error.task.move.not_ready",
		"a move with no task": "error.task.move.invalid",
		"a move with a task that its schema refuses": "error.task.move.invalid",
		"a status outside the enum": "error.task.move.invalid",
		"a mover outside the enum": "error.task.move.invalid",
	});
});

test("edge case: refuses every move out of a terminal status, and after a completed execution accepts only the moves that lead to completed", () => {
	const terminalList = [TaskStatus.completed, TaskStatus.discarded];
	const codeList = terminalList.flatMap((from) =>
		lastExecutionList.flatMap((lastExecution) =>
			moveListFrom({ status: from, lastExecution, task }).map(codeOf),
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
	for (const outcomeList of [
		[TaskStatus.available as typeof TaskStatus.blocked],
		[undefined, TaskStatus.blocked],
		[TaskStatus.completed, TaskStatus.blocked],
		[TaskStatus.completed, undefined],
		[undefined, undefined],
	]) {
		assert.throws(
			() => lastExecutionOf(outcomeList),
			(error) => errorListOf(error)[0]?.code === "error.task.outcome.invalid",
			JSON.stringify(outcomeList),
		);
	}
});

test("edge case: a walk from a pending task with empty sections reaches each pair that validate accepts and no other, lets that task only be discarded until its sections are filled, and starts no execution after a completed one", () => {
	const stateList = walk([start], strictStart);
	const reachedList = [
		...new Set(stateList.filter((state) => !isEmpty(state.task)).map(pairOf)),
	].sort();
	assert.deepEqual(
		stateList
			.filter((state) => isEmpty(state.task))
			.map(pairOf)
			.sort(),
		["none/discarded", "none/pending"],
	);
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
	const looseList = walk([start], looseStart);
	assert.deepEqual([...new Set(looseList.map(pairOf))].sort(), pairList);
	assert.ok(looseList.some((state) => state.isAfterCompleted));
});
