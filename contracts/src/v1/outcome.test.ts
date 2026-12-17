import assert from "node:assert/strict";
import { test } from "node:test";
import { RecordLinkError, RecordValueError } from "./error.ts";
import type { Evidence } from "./evidence.ts";
import type { Execution } from "./execution.ts";
import { outcomeOf } from "./outcome.ts";
import { type Task, TaskStatus } from "./task.ts";

const task: Task = {
	id: "task_01M981GB8RE1MZAT152CFPM7ZZ",
	name: "Add a health endpoint",
	verification: ["make"],
	requirement: "Do it.",
	criterion: "Keep it small.",
};
const execution: Execution = {
	id: "execution_01M981GB8V1CQZ5GG4FAQQJ6X4",
	task_id: task.id,
	worker_id: "worker_01M981GB8V1CQZ5GG4FAQQJ6X3",
	platform: "container",
	model: "anthropic/claude-sonnet-4-6:off",
	revision: "unknown",
	started_at: 1,
	ended_at: 2,
	evidence: [],
	error: null,
};
const evidence: Evidence = {
	id: "evidence_01M981GB8V1CQZ5GG4FAQQJ6X5",
	execution_id: execution.id,
	name: "make",
	verification: { command: "make", exit_code: 0, duration_ms: 1, round: 0 },
	content: null,
};
const otherEvidence: Evidence = {
	...evidence,
	id: "evidence_01M981GB8WVZ5VE0P64ZNP9VR5",
	execution_id: "execution_01M981GB8WVZ5VE0P64ZNP9VR4",
};

test("happy case: an ended execution with a passing evidence for each command is completed", () => {
	assert.equal(
		outcomeOf({ task, execution, evidenceList: [evidence] }),
		TaskStatus.completed,
	);
});

test("edge case: the function checks its rows, and judges an execution by its own evidence and its own task", () => {
	assert.equal(
		outcomeOf({ task, execution, evidenceList: [evidence, otherEvidence] }),
		TaskStatus.completed,
	);
	assert.equal(
		outcomeOf({ task, execution, evidenceList: [otherEvidence] }),
		TaskStatus.blocked,
	);
	for (const error of ["", "   "]) {
		assert.throws(
			() =>
				outcomeOf({
					task,
					execution: { ...execution, error },
					evidenceList: [evidence],
				}),
			(thrown) =>
				thrown instanceof RecordValueError &&
				thrown.code === "error.outcome.record.invalid",
			JSON.stringify(error),
		);
	}
	assert.equal(
		outcomeOf({
			task,
			execution: { ...execution, error: "boom\n" },
			evidenceList: [evidence],
		}),
		TaskStatus.blocked,
	);
	assert.throws(
		() =>
			outcomeOf({
				task,
				execution: { ...execution, task_id: "task_01M981GB8RE1MZAT152CFPM7Z0" },
				evidenceList: [evidence],
			}),
		(error) =>
			error instanceof RecordLinkError &&
			error.code === "error.execution.task_id.mismatch",
	);
});
