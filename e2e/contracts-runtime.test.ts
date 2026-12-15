import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
	accept,
	acceptEach,
	editExecution,
	editSeveral,
	keep,
	otherId,
	type RecordEdit,
	type RuntimeWrite,
	recordFile,
	refuseEach,
	runtimeFile,
	setStatus,
	severalExecutionIdList,
	severalTaskIdList,
	validateAfter,
	visibleAt,
	workerId,
	writeRuntime,
} from "./support/contract.ts";

const heldExecutionPath = `task/${severalTaskIdList[1]}/execution/${severalExecutionIdList[1]}/${recordFile}`;
const heldLease = `"worker_id": "${workerId}",\n\t"visible_at": 1765101599000`;
const heartbeatLine = "heartbeat_at: 1765098010000";

const editHeldRuntime = (from: string, to: string): RecordEdit => ({
	...editSeveral("task", 1),
	file: runtimeFile,
	from,
	to,
});

const editHeldExecution = (from: string, to: string): RecordEdit => ({
	...editSeveral("execution", 1),
	from,
	to,
});

const runtimeOf = (status: number, column: string): RuntimeWrite =>
	writeRuntime(`{"version": 1, "status": ${status}, "message": []${column}}`);

const heartbeatErrorOf = (code: string): RegExp =>
	new RegExp(
		`^task/task_\\w+/execution/execution_\\w+/record\\.md: error\\.execution\\.heartbeat_at\\.${code} \\{"path":"heartbeat_at"\\}\n`,
	);

const runtimeErrorOf = (code: string, path: string): RegExp =>
	new RegExp(
		`^task/task_\\w+/runtime\\.json: error\\.task\\.${code} \\{"path":"${path}"\\}\n$`,
	);

describe("validate the lease of a task and the heartbeat of an execution", {
	concurrency: true,
}, () => {
	test("happy case: accepts a task that a worker holds until its deadline, and an execution with its last heartbeat", async () => {
		const result = await validateAfter("several", keep);
		accept(result);
		assert.match(
			result.output,
			new RegExp(
				`${severalTaskIdList[1]}: executing\n${severalExecutionIdList[1]}: running\n`,
			),
		);
	});

	test("edge case: accepts a deadline that passed, a paused task that keeps its lease or has none, and a heartbeat at the start or at the end", async () => {
		await acceptEach("several", [
			{
				name: "a deadline that passed long ago",
				change: editHeldRuntime(
					'"visible_at": 1765101599000',
					'"visible_at": 0',
				),
				shown: /: executing\n/,
			},
			{
				name: "a deadline at the last moment",
				change: editHeldRuntime(
					'"visible_at": 1765101599000',
					'"visible_at": 8640000000000000',
				),
				shown: /: executing\n/,
			},
			{
				name: "a paused task with a running execution keeps its lease",
				change: editHeldRuntime('"status": 2', '"status": -2'),
				shown: new RegExp(`${severalTaskIdList[1]}: paused\n`),
			},
			{
				name: "a running execution with no heartbeat yet",
				change: editHeldExecution(`${heartbeatLine}\n`, ""),
				shown: /execution_\w+: running\n/,
			},
			{
				name: "a heartbeat at the start of the execution",
				change: editHeldExecution(heartbeatLine, "heartbeat_at: 1765098000000"),
				shown: /execution_\w+: running\n/,
			},
			{
				name: "a paused task whose execution ended and that holds no lease",
				change: [
					editHeldRuntime(`"status": 2,\n\t${heldLease}`, '"status": -2'),
					editHeldExecution(
						heartbeatLine,
						`${heartbeatLine}\nended_at: 1765098020000`,
					),
				],
				shown: new RegExp(`${severalTaskIdList[1]}: paused\n`),
			},
		]);
		await acceptEach("completed", [
			{
				name: "a heartbeat at the end of the execution",
				change: editExecution(
					"heartbeat_at: 1765095230000",
					"heartbeat_at: 1765095240000",
				),
				shown: /execution_\w+: completed\n/,
			},
			{
				name: "an ended execution with no heartbeat",
				change: editExecution("heartbeat_at: 1765095230000\n", ""),
				shown: /execution_\w+: completed\n/,
			},
		]);
	});

	test("edge case: refuses a lease column that breaks its schema, comes alone, is missing while executing or is held in another status", async () => {
		const lease = `"worker_id": "${workerId}", "visible_at": ${visibleAt}`;
		await refuseEach("available", [
			{
				name: "a worker id with no deadline",
				change: runtimeOf(2, `, "worker_id": "${workerId}"`),
				reason: runtimeErrorOf("worker_id.without_visible_at", "worker_id"),
			},
			{
				name: "a deadline with no worker id",
				change: runtimeOf(-2, `, "visible_at": ${visibleAt}`),
				reason: runtimeErrorOf("visible_at.without_worker_id", "visible_at"),
			},
			{
				name: "an executing task with no lease",
				change: runtimeOf(2, ""),
				reason: runtimeErrorOf("worker_id.missing", "worker_id"),
			},
			...[
				["pending", 0],
				["available", 1],
				["blocked", -1],
				["completed", 3],
				["discarded", -3],
			].map(([name, status]) => ({
				name: `a ${name} task with a lease`,
				change: runtimeOf(Number(status), `, ${lease}`),
				reason: runtimeErrorOf("worker_id.unexpected", "worker_id"),
			})),
			...["agent_01M97XEYR9ZQ8N5M2J7H9XCVAB", "worker_1", ""].map((value) => ({
				name: `a worker id ${JSON.stringify(value)}`,
				change: runtimeOf(
					2,
					`, "worker_id": "${value}", "visible_at": ${visibleAt}`,
				),
				reason: runtimeErrorOf("worker_id.malformed_pattern", "worker_id"),
			})),
			...[
				["-1", "too_small"],
				["8640000000000001", "too_big"],
				["1.5", "invalid_type"],
				['"1765101600000"', "invalid_type"],
			].map(([value, reason]) => ({
				name: `a deadline ${value}`,
				change: runtimeOf(
					2,
					`, "worker_id": "${workerId}", "visible_at": ${value}`,
				),
				reason: runtimeErrorOf(`visible_at.${reason}`, "visible_at"),
			})),
		]);
	});

	test("edge case: refuses a running execution that the worker of the lease did not open", async () => {
		const notHolder = new RegExp(
			`^${heldExecutionPath.replaceAll(".", "\\.")}: error\\.execution\\.worker_id\\.not_holder\n$`,
		);
		await refuseEach("several", [
			{
				name: "an executing task held by another worker",
				change: editHeldRuntime(workerId, otherId(workerId)),
				reason: notHolder,
			},
			{
				name: "a paused task held by another worker",
				change: [
					editHeldRuntime(workerId, otherId(workerId)),
					editHeldRuntime('"status": 2', '"status": -2'),
				],
				reason: notHolder,
			},
			{
				name: "a paused task with no lease",
				change: editHeldRuntime(`"status": 2,\n\t${heldLease}`, '"status": -2'),
				reason: notHolder,
			},
		]);
	});

	test("edge case: refuses a heartbeat before the start or after the end of its execution, or that breaks its schema", async () => {
		await refuseEach("completed", [
			{
				name: "a heartbeat before the start",
				change: editExecution(
					"heartbeat_at: 1765095230000",
					"heartbeat_at: 1765094399999",
				),
				reason: heartbeatErrorOf("before_started_at"),
			},
			{
				name: "a heartbeat after the end",
				change: editExecution(
					"heartbeat_at: 1765095230000",
					"heartbeat_at: 1765095240001",
				),
				reason: heartbeatErrorOf("after_ended_at"),
			},
			...[
				["-1", "too_small"],
				["1.5", "invalid_type"],
				["'1765095230000'", "invalid_type"],
			].map(([value, reason]) => ({
				name: `a heartbeat ${value}`,
				change: editExecution(
					"heartbeat_at: 1765095230000",
					`heartbeat_at: ${value}`,
				),
				reason: heartbeatErrorOf(reason ?? ""),
			})),
		]);
	});
});

const messageTaskId = "task_01M9AJMHTSTP4MSNE988NTZ5J4";
const messageExecutionId = "execution_01M9AJMHTXM09FX6HGNTWQ77XQ";
const messageId = "message_01M9AJMHTZ3Q8V6K2N4P7R9T1W";
const messageStartedAt = 1765098000000;
const messageTextLimit = 65_536;
const messageWaitLimit = 100;

interface MessageDraft {
	id?: string;
	execution_id?: string;
	text?: unknown;
	created_at?: unknown;
	[key: string]: unknown;
}

const messageOf = (draft: MessageDraft = {}): MessageDraft => ({
	id: messageId,
	execution_id: messageExecutionId,
	text: "use the v2 endpoint",
	created_at: messageStartedAt + 5000,
	...draft,
});

const messageRuntimeOf = (status: number, messageList: unknown): string =>
	JSON.stringify({
		version: 1,
		status,
		worker_id: workerId,
		visible_at: 1765101599000,
		message: messageList,
	});

const withMessage = (messageList: unknown, status = 2): RuntimeWrite =>
	writeRuntime(messageRuntimeOf(status, messageList));

const messageIdOf = (position: number): string =>
	`${messageId.slice(0, -3)}${String(position).padStart(3, "0")}`;

const messageFormErrorOf = (code: string, path: string): RegExp =>
	new RegExp(
		`^task/${messageTaskId}/runtime\\.json: error\\.task\\.message\\.${code} \\{"path":"${path}"\\}\n$`,
	);

const messageLinkErrorOf = (code: string, id = messageId): RegExp =>
	new RegExp(
		`task/${messageTaskId}/runtime\\.json: error\\.task\\.message\\.${code} \\{"message":"${id}"\\}\n`,
	);

describe("validate the messages of a task", { concurrency: true }, () => {
	test("happy case: accepts a message that waits for the running execution of an executing task", async () => {
		const result = await validateAfter("message", keep);
		accept(result);
		assert.match(
			result.output,
			new RegExp(
				`${messageTaskId}: executing\n${messageExecutionId}: running\n$`,
			),
		);
	});

	test("edge case: accepts a message at each limit, several messages, and a paused task that keeps its messages", async () => {
		await acceptEach("message", [
			{
				name: "a text of the limit in bytes, with several lines",
				change: withMessage([
					messageOf({ text: `a\n${"é".repeat((messageTextLimit - 2) / 2)}` }),
				]),
			},
			{
				name: "the limit of waiting messages",
				change: withMessage(
					Array.from({ length: messageWaitLimit }, (_item, position) =>
						messageOf({ id: messageIdOf(position) }),
					),
				),
			},
			{
				name: "a message created at the start of its execution",
				change: withMessage([messageOf({ created_at: messageStartedAt })]),
			},
			{
				name: "a paused task that keeps its message",
				change: withMessage([messageOf()], -2),
				shown: new RegExp(`${messageTaskId}: paused\n`),
			},
			{
				name: "no message",
				change: withMessage([]),
			},
		]);
	});

	test("edge case: refuses a message that breaks its form", async () => {
		await refuseEach("message", [
			{
				name: "a message that is not a map",
				change: withMessage(["use the v2 endpoint"]),
				reason: messageFormErrorOf("invalid_type", "message.0"),
			},
			{
				name: "a message with a key it does not know",
				change: withMessage([messageOf({ kind: "note" })]),
				reason:
					/^task\/task_\w+\/runtime\.json: error\.task\.message\.unknown_key \{"path":"message\.0","key":"kind"\}\n$/,
			},
			{
				name: "a message with no text",
				change: withMessage([messageOf({ text: undefined })]),
				reason: messageFormErrorOf("missing", "message.0.text"),
			},
			{
				name: "a text that is empty after the trim",
				change: withMessage([messageOf({ text: " \n " })]),
				reason: messageFormErrorOf("too_small", "message.0.text"),
			},
			{
				name: "a text one byte over the limit",
				change: withMessage([
					messageOf({ text: `abc${"é".repeat((messageTextLimit - 2) / 2)}` }),
				]),
				reason: messageFormErrorOf("too_big", "message.0.text"),
			},
			{
				name: "one message over the limit of waiting messages",
				change: withMessage(
					Array.from({ length: messageWaitLimit + 1 }, (_item, position) =>
						messageOf({ id: messageIdOf(position) }),
					),
				),
				reason: messageFormErrorOf("too_big", "message"),
			},
			{
				name: "an id of another entity",
				change: withMessage([messageOf({ id: messageExecutionId })]),
				reason: messageFormErrorOf("malformed_pattern", "message.0.id"),
			},
			{
				name: "a creation time that is not an integer",
				change: withMessage([messageOf({ created_at: 1.5 })]),
				reason: messageFormErrorOf("invalid_type", "message.0.created_at"),
			},
		]);
	});

	test("edge case: refuses a message that does not belong to a running execution of its task, comes twice or comes before its execution", async () => {
		await refuseEach("message", [
			{
				name: "a message of an execution that the task does not hold",
				change: withMessage([
					messageOf({ execution_id: otherId(messageExecutionId) }),
				]),
				reason: messageLinkErrorOf("execution_unknown"),
			},
			{
				name: "a message of an execution that ended",
				change: [
					editExecution(
						"heartbeat_at: 1765098010000",
						"heartbeat_at: 1765098010000\nended_at: 1765098020000",
					),
					setStatus("paused"),
					withMessage([messageOf()], -2),
				],
				reason: messageLinkErrorOf("execution_ended"),
			},
			{
				name: "a message in a task that is not executing or paused",
				change: writeRuntime(
					JSON.stringify({ version: 1, status: 3, message: [messageOf()] }),
				),
				reason: messageLinkErrorOf("unexpected"),
			},
			{
				name: "two messages with one id",
				change: withMessage([messageOf(), messageOf({ text: "again" })]),
				reason: messageLinkErrorOf("duplicated_id"),
			},
			{
				name: "a message created before its execution started",
				change: withMessage([messageOf({ created_at: messageStartedAt - 1 })]),
				reason: messageLinkErrorOf("before_started_at"),
			},
		]);
	});
});
