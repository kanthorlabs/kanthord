import assert from "node:assert/strict";
import { rmSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";
import {
	accept,
	acceptEach,
	applyChange,
	type Change,
	edit,
	editSeveral,
	endLine,
	evidencePathOf,
	idOf,
	keep,
	listOf,
	pathListOf,
	pathOf,
	refuseEach,
	runtimeFile,
	setStatus,
	severalExecutionIdList,
	severalTaskIdList,
	unmeasured,
	validateAfter,
	visibleAt,
	workerId,
	writeExecution,
} from "./support/contract.ts";

const retriedTaskId = "task_01M981GB8RE1MZAT152CFPM7ZZ";
const thirdExecutionId = "execution_01M981GB8XVZ5VE0P64ZNP9VR4";
const lastEndLine = "ended_at: 1765098600000\n";

const afterCompletedReason =
	/task\/task_\w+\/execution\/execution_01M981GB8WVZ5VE0P64ZNP9VR4\/record\.md: error\.directory\.execution\.after_completed/;

const completeFirstExecution: Change = {
	alter: (directory: string) => {
		edit({
			directory,
			path: evidencePathOf(directory, 1),
			from: "exit_code: 1",
			to: "exit_code: 0",
		});
	},
};

const endFirstExecutionLater: Change = {
	alter: (directory: string) => {
		applyChange(directory, unmeasured);
		edit({
			directory,
			path: pathListOf(directory, "execution")[0] ?? "",
			from: endLine,
			to: "",
		});
	},
};

const runLastExecution: Change = {
	alter: (directory: string) => {
		applyChange(directory, unmeasured);
		edit({
			directory,
			path: pathListOf(directory, "execution")[1] ?? "",
			from: lastEndLine,
			to: "",
		});
		applyChange(directory, setStatus("executing"));
	},
};

describe("validate several executions", { concurrency: true }, () => {
	test("happy case: accepts two executions of one task and shows the outcome of each", async () => {
		const result = await validateAfter("retried", keep);
		accept(result);
		assert.match(
			result.output,
			/task_\w+: completed\nexecution_\w+: blocked\nexecution_\w+: completed\n$/,
		);
	});

	test("edge case: shows the last execution as running while it has no end", async () => {
		await acceptEach("retried", [
			{
				name: "the last execution runs",
				change: runLastExecution,
				shown:
					/task_\w+: executing\nexecution_\w+: blocked\nexecution_\w+: running\n$/,
			},
		]);
	});

	test("edge case: refuses executions that run or overlap out of order, and an evidence that belongs to two of them", async () => {
		await refuseEach("retried", [
			{
				name: "two executions that run",
				change: listOf(endFirstExecutionLater, runLastExecution),
				reason:
					/task\/task_\w+: error\.directory\.execution\.multiple_running \{"count":2\}/,
			},
			{
				name: "a first execution that still runs after the last one ended",
				change: endFirstExecutionLater,
				reason:
					/execution\/execution_01M981GB8V1CQZ5GG4FAQQJ6X4\/record\.md: error\.directory\.execution\.running_not_last/,
			},
			{
				name: "a second execution that starts before the first one ends",
				change: {
					alter: (directory: string) => {
						edit({
							directory,
							path: pathListOf(directory, "execution")[1] ?? "",
							from: "started_at: 1765098000000",
							to: "started_at: 1765094500000",
						});
					},
				},
				reason:
					/execution\/execution_01M981GB8WVZ5VE0P64ZNP9VR4\/record\.md: error\.execution\.started_at\.before_previous_end/,
			},
			{
				name: "an evidence that links a file of the other execution",
				change: {
					alter: (directory: string) => {
						const pathList = pathListOf(directory, "execution");
						edit({
							directory,
							path: pathListOf(directory, "evidence").at(-1) ?? "",
							from: `execution/${idOf(pathList[1] ?? "")}/file/`,
							to: `execution/${idOf(pathList[0] ?? "")}/file/`,
						});
					},
				},
				reason:
					/evidence\/evidence_\w+\/record\.md: error\.evidence\.link\.outside_execution_directory/,
			},
			{
				name: "an evidence that two executions list",
				change: {
					alter: (directory: string) => {
						const pathList = pathListOf(directory, "execution");
						const id = idOf(pathOf(directory, "evidence"));
						edit({
							directory,
							path: pathList[1] ?? "",
							from: "evidence:\n",
							to: `evidence:\n  - ${id}\n`,
						});
					},
				},
				reason:
					/execution\/execution_\w+\/record\.md: error\.execution\.evidence\.missing_record/,
			},
		]);
	});

	test("edge case: refuses an execution after a completed one", async () => {
		await refuseEach("retried", [
			{
				name: "a blocked execution after a completed one",
				change: {
					alter: (directory: string) => {
						applyChange(directory, completeFirstExecution);
						edit({
							directory,
							path: evidencePathOf(directory, 4),
							from: "exit_code: 0",
							to: "exit_code: 1",
						});
						applyChange(directory, setStatus("blocked"));
					},
				},
				reason: new RegExp(`^${afterCompletedReason.source}\n$`),
			},
			{
				name: "a running execution after a completed one",
				change: listOf(completeFirstExecution, runLastExecution),
				reason: new RegExp(`^${afterCompletedReason.source}\n$`),
			},
			{
				name: "a completed execution after a completed one",
				change: completeFirstExecution,
				reason: new RegExp(`^${afterCompletedReason.source}\n$`),
			},
			{
				name: "a blocked execution after a completed one, of a task that is still completed",
				change: {
					alter: (directory: string) => {
						applyChange(directory, completeFirstExecution);
						edit({
							directory,
							path: pathListOf(directory, "execution")[1] ?? "",
							from: "## Error\n",
							to: "## Error\n\nerror.agent.run.failed\n",
						});
					},
				},
				reason: new RegExp(`^${afterCompletedReason.source}\n$`),
			},
			{
				name: "each of two executions after a completed one",
				change: {
					alter: (directory: string) => {
						applyChange(directory, completeFirstExecution);
						writeExecution(directory, {
							id: thirdExecutionId,
							lineList: [
								`task_id: ${retriedTaskId}`,
								"started_at: 1765098700000",
								"ended_at: 1765098800000",
							],
						});
						applyChange(directory, setStatus("blocked"));
					},
				},
				reason: new RegExp(
					`^${afterCompletedReason.source}\ntask/${retriedTaskId}/execution/${thirdExecutionId}/record\\.md: error\\.directory\\.execution\\.after_completed\n$`,
				),
			},
		]);
	});
});

const laterExecutionId = "execution_01M9AJMHTZM09FX6HGNTWQ77XQ";

describe("validate several tasks", { concurrency: true }, () => {
	test("happy case: accepts a root with several tasks, and shows each task with its status and its executions", async () => {
		const result = await validateAfter("several", keep);
		accept(result);
		assert.equal(
			result.output,
			[
				"The root follows the contract.",
				`${severalTaskIdList[0]}: completed`,
				`${severalExecutionIdList[0]}: completed`,
				`${severalTaskIdList[1]}: executing`,
				`${severalExecutionIdList[1]}: running`,
				`${severalTaskIdList[2]}: pending`,
				"",
			].join("\n"),
		);
	});

	test("edge case: applies the rules of the executions to each task, and not to the root", async () => {
		await acceptEach("several", [
			{
				name: "one running execution for each of two tasks",
				change: {
					alter: (directory: string) => {
						applyChange(directory, unmeasured);
						applyChange(directory, {
							...editSeveral("execution", 0),
							from: endLine,
						});
						applyChange(directory, {
							...editSeveral("task", 0),
							file: runtimeFile,
							from: '"status": 3',
							to: `"status": 2, "worker_id": "${workerId}", "visible_at": ${visibleAt}`,
						});
					},
				},
				shown: /: executing\nexecution_\w+: running\ntask_\w+: executing\n/,
			},
			{
				name: "an execution of one task that starts before the execution of another task ended",
				change: {
					...editSeveral("execution", 1),
					from: "started_at: 1765098000000",
					to: "started_at: 1765094500000",
				},
			},
			{
				name: "an execution of one task after a completed execution of another task",
				change: {
					alter: (directory: string) => {
						writeExecution(directory, {
							id: laterExecutionId,
							lineList: [
								`task_id: ${severalTaskIdList[2]}`,
								"started_at: 1765099000000",
							],
						});
						applyChange(directory, {
							...editSeveral("task", 2),
							file: runtimeFile,
							from: '"status": 0',
							to: `"status": 2, "worker_id": "${workerId}", "visible_at": ${visibleAt}`,
						});
					},
				},
				shown: new RegExp(
					`${severalTaskIdList[2]}: executing\n${laterExecutionId}: running\n$`,
				),
			},
		]);
	});

	test("edge case: refuses a task that breaks a rule beside tasks that keep it, and names its files", async () => {
		await refuseEach("several", [
			{
				name: "two running executions of one task",
				change: {
					alter: (directory: string) => {
						writeExecution(directory, {
							id: laterExecutionId,
							lineList: [
								`task_id: ${severalTaskIdList[1]}`,
								"started_at: 1765099000000",
							],
						});
					},
				},
				reason: new RegExp(
					`^task/${severalTaskIdList[1]}: error\\.directory\\.execution\\.multiple_running \\{"count":2\\}\ntask/${severalTaskIdList[1]}/execution/${severalExecutionIdList[1]}/record\\.md: error\\.directory\\.execution\\.running_not_last\n$`,
				),
			},
			{
				name: "an execution after the completed execution of its task",
				change: {
					alter: (directory: string) => {
						writeExecution(directory, {
							id: laterExecutionId,
							lineList: [
								`task_id: ${severalTaskIdList[0]}`,
								"started_at: 1765099000000",
								"ended_at: 1765099100000",
							],
						});
						applyChange(directory, setStatus("blocked"));
					},
				},
				reason: new RegExp(
					`^task/${severalTaskIdList[0]}/execution/${laterExecutionId}/record\\.md: error\\.directory\\.execution\\.after_completed\n$`,
				),
			},
			{
				name: "a status that the executions of its task cannot give",
				change: {
					...editSeveral("task", 2),
					file: runtimeFile,
					from: '"status": 0',
					to: '"status": 3',
				},
				reason: new RegExp(
					`^task/${severalTaskIdList[2]}/runtime\\.json: error\\.task\\.status\\.unreachable \\{"status":3,"last_execution":"none"\\}\n$`,
				),
			},
			{
				name: "a verification of a command that only another task holds",
				change: {
					...editSeveral("task", 0),
					from: "  - pnpm run check",
					to: "  - pnpm run lint",
				},
				reason:
					/^task\/task_\w+\/execution\/execution_\w+\/evidence\/evidence_\w+\/record\.md: error\.evidence\.verification\.unknown_command \{"command":"pnpm run check"\}\n$/,
			},
			{
				name: "a task with no runtime file beside two tasks with one",
				change: {
					alter: (directory: string) => {
						rmSync(
							join(directory, "task", severalTaskIdList[2] ?? "", runtimeFile),
						);
					},
				},
				reason: new RegExp(
					`^task/${severalTaskIdList[2]}/runtime\\.json: error\\.directory\\.runtime\\.missing\n$`,
				),
			},
		]);
	});
});
