import { z } from "zod";
import { RecordLinkError, RecordValueError } from "./error.ts";
import { Evidence } from "./evidence.ts";
import { Execution } from "./execution.ts";
import { Task, TaskStatus } from "./task.ts";

export type Outcome = typeof TaskStatus.completed | typeof TaskStatus.blocked;

export interface OutcomeParams {
	task: Task;
	execution: Execution;
	evidenceList: Evidence[];
}

export const lastRoundOf = (evidenceList: Evidence[]): number =>
	evidenceList.reduce(
		(round, evidence) => Math.max(round, evidence.verification?.round ?? 0),
		0,
	);

const hasPassed = (command: string, evidenceList: Evidence[]): boolean => {
	const resultList = evidenceList.filter(
		(evidence) => evidence.verification?.command === command,
	);
	return (
		resultList.length === 1 && resultList[0]?.verification?.exit_code === 0
	);
};

const Params = z.strictObject({
	task: Task,
	execution: Execution,
	evidenceList: z.array(Evidence),
});

const checked = (params: OutcomeParams): OutcomeParams => {
	const parsed = Params.safeParse(params);
	if (!parsed.success) {
		throw new RecordValueError("error.outcome.record.invalid", {
			detail: {
				path: parsed.error.issues.map((issue) => issue.path.join(".")),
			},
		});
	}
	return parsed.data;
};

export const outcomeOf = (input: OutcomeParams): Outcome | undefined => {
	const params = checked(input);
	if (params.execution.task_id !== params.task.id) {
		throw new RecordLinkError("error.execution.task_id.mismatch", {
			detail: { execution: params.execution.id },
		});
	}
	if (params.execution.ended_at === undefined) {
		return undefined;
	}
	const ownList = params.evidenceList.filter(
		(evidence) => evidence.execution_id === params.execution.id,
	);
	const lastRound = lastRoundOf(ownList);
	const lastList = ownList.filter(
		(evidence) => evidence.verification?.round === lastRound,
	);
	const isCompleted =
		params.execution.error === null &&
		params.task.verification.every((command) => hasPassed(command, lastList));
	return isCompleted ? TaskStatus.completed : TaskStatus.blocked;
};
