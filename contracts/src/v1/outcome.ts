import { RecordLinkError } from "./error.ts";
import type { Evidence } from "./evidence.ts";
import type { Execution } from "./execution.ts";
import { type Task, TaskStatus } from "./task.ts";

export type Outcome = typeof TaskStatus.completed | typeof TaskStatus.blocked;

export interface OutcomeParams {
	task: Task;
	execution: Execution;
	evidenceList: Evidence[];
}

const hasPassed = (command: string, evidenceList: Evidence[]): boolean => {
	const resultList = evidenceList.filter(
		(evidence) => evidence.verification?.command === command,
	);
	return (
		resultList.length === 1 && resultList[0]?.verification?.exit_code === 0
	);
};

export const outcomeOf = (params: OutcomeParams): Outcome | undefined => {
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
	const isCompleted =
		params.execution.error === null &&
		params.task.verification.every((command) => hasPassed(command, ownList));
	return isCompleted ? TaskStatus.completed : TaskStatus.blocked;
};
