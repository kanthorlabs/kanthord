import assert from "node:assert/strict";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, test } from "node:test";
import {
	accept,
	acceptEach,
	applyChange,
	type Change,
	editEvidence,
	editExecution,
	editTask,
	endLine,
	evidencePathOf,
	executionId,
	fileDirectoryOf,
	idOf,
	keep,
	listOf,
	pathOf,
	recordFile,
	refuseEach,
	running,
	type StatusName,
	setStatus,
	statusByName,
	unmeasured,
	validateAfter,
	verification,
	writeExecution,
} from "./support/contract.ts";

interface Pair {
	lastExecution: string;
	example: string;
	change: Change;
	statusList: StatusName[];
}

const pairList: Pair[] = [
	{
		lastExecution: "none",
		example: "available",
		change: keep,
		statusList: ["pending", "available", "paused", "discarded", "executing"],
	},
	{
		lastExecution: "running",
		example: "completed",
		change: listOf(unmeasured, editExecution(endLine, "")),
		statusList: ["executing", "paused"],
	},
	{
		lastExecution: "completed",
		example: "completed",
		change: keep,
		statusList: ["executing", "completed", "paused"],
	},
	{
		lastExecution: "blocked",
		example: "blocked",
		change: keep,
		statusList: ["executing", "blocked", "available", "paused", "discarded"],
	},
];

const statusNameList = Object.keys(statusByName) as StatusName[];

const refusedListOf = (pair: Pair): StatusName[] =>
	statusNameList.filter((name) => !pair.statusList.includes(name));

describe("status of a task", { concurrency: true }, () => {
	test("happy case: accepts each status that the executions of the task can give", async () => {
		await Promise.all(
			pairList.map((pair) =>
				acceptEach(
					pair.example,
					pair.statusList.map((name) => ({
						name: `${name} when the last execution is ${pair.lastExecution}`,
						change: listOf(pair.change, setStatus(name)),
						shown: new RegExp(`task_\\w+: ${name}\n`),
					})),
				),
			),
		);
		assert.equal(pairList.flatMap((pair) => pair.statusList).length, 15);
	});

	test("edge case: refuses each status that the executions of the task cannot give", async () => {
		await Promise.all(
			pairList.map((pair) =>
				refuseEach(
					pair.example,
					refusedListOf(pair).map((name) => ({
						name: `${name} when the last execution is ${pair.lastExecution}`,
						change: listOf(pair.change, setStatus(name)),
						reason: new RegExp(
							`^task/task_\\w+/runtime\\.json: error\\.task\\.status\\.unreachable \\{"status":${statusByName[name]},"last_execution":"${pair.lastExecution}"\\}\n$`,
						),
					})),
				),
			),
		);
		assert.equal(pairList.flatMap(refusedListOf).length, 13);
	});

	test("edge case: accepts an empty section only while the status is pending or discarded", async () => {
		const emptyRequirement = editTask(
			'The server answers `GET /health` with status 200 and the body `{"status":"ok"}`.\n',
			"",
		);
		const emptyCriterion = editTask(
			"The endpoint needs no token. The existing endpoints keep their behaviour.\n",
			"  \n",
		);
		await acceptEach("available", [
			{
				name: "a pending task with an empty requirement",
				change: [emptyRequirement, setStatus("pending")],
				shown: /task_\w+: pending\n$/,
			},
			{
				name: "a pending task with a criterion of two spaces, and an empty requirement",
				change: [emptyRequirement, emptyCriterion, setStatus("pending")],
				shown: /task_\w+: pending\n$/,
			},
			{
				name: "a discarded task with an empty requirement",
				change: [emptyRequirement, setStatus("discarded")],
				shown: /task_\w+: discarded\n$/,
			},
			{
				name: "a discarded task with a criterion of two spaces, and an empty requirement",
				change: [emptyRequirement, emptyCriterion, setStatus("discarded")],
				shown: /task_\w+: discarded\n$/,
			},
		]);
		await refuseEach(
			"available",
			statusNameList
				.filter((name) => name !== "pending" && name !== "discarded")
				.flatMap((name) => [
					{
						name: `the status ${name} with an empty requirement`,
						change: [emptyRequirement, setStatus(name)],
						reason:
							/^task\/task_\w+\/record\.md: error\.task\.requirement\.empty \{"path":"requirement"\}\n$/,
					},
					{
						name: `the status ${name} with a criterion of two spaces`,
						change: [emptyCriterion, setStatus(name)],
						reason:
							/^task\/task_\w+\/record\.md: error\.task\.criterion\.empty \{"path":"criterion"\}\n$/,
					},
				]),
		);
	});
});

interface RoundDraft {
	position: number;
	round: number;
	exitCode: number;
}

const evidenceListPattern = "evidence:\n";

const addRound = (directory: string, draft: RoundDraft): void => {
	const path = evidencePathOf(directory, draft.position);
	const id = idOf(path);
	const roundId = `${id.slice(0, -3)}R${draft.round}${draft.position}`;
	const target = join(dirname(dirname(path)), roundId);
	mkdirSync(join(directory, target));
	const record = readFileSync(join(directory, path), "utf8")
		.split("\n")
		.filter((line) => !line.startsWith("link: "))
		.map((line) => {
			if (line.startsWith("  exit_code: ")) {
				return `  exit_code: ${draft.exitCode}`;
			}
			return line.startsWith("  round: ") ? `  round: ${draft.round}` : line;
		})
		.join("\n")
		.replace(id, roundId);
	writeFileSync(join(directory, target, recordFile), record);
	const executionPath = pathOf(directory, "execution");
	const text = readFileSync(join(directory, executionPath), "utf8");
	const start = text.indexOf(evidenceListPattern) + evidenceListPattern.length;
	const end = [text.indexOf("measurement:", start), text.indexOf("---", start)]
		.filter((position) => position !== -1)
		.reduce((first, second) => Math.min(first, second));
	const idList = [
		...text
			.slice(start, end)
			.split("\n")
			.filter((line) => line !== ""),
		`  - ${roundId}`,
	].sort();
	writeFileSync(
		join(directory, executionPath),
		`${text.slice(0, start)}${idList.join("\n")}\n${text.slice(end)}`,
	);
};

describe("outcome", { concurrency: true }, () => {
	test("happy case: is completed when each command has a verification with exit code 0", async () => {
		const result = await validateAfter("completed", keep);
		accept(result);
		assert.match(result.output, /execution_\w+: completed\n$/);
	});

	test("edge case: is blocked when a command failed, a command has no evidence, or the error section holds text", async () => {
		await Promise.all([
			acceptEach("blocked", [
				{
					name: "one command exited with another code",
					change: keep,
					shown: /execution_\w+: blocked\n$/,
				},
			]),
			acceptEach("completed", [
				{
					name: "one command has no evidence",
					change: {
						alter: (directory: string) => {
							const path = evidencePathOf(directory, 1);
							applyChange(directory, editExecution(`  - ${idOf(path)}\n`, ""));
							rmSync(join(directory, dirname(path)), { recursive: true });
							rmSync(join(fileDirectoryOf(directory), "verification", "2.txt"));
							applyChange(directory, setStatus("blocked"));
						},
					},
					shown: /execution_\w+: blocked\n$/,
				},
				{
					name: "the error section is not empty",
					change: listOf(
						editExecution(
							"## Error",
							"## Error\n\nError: the model request failed",
						),
						setStatus("blocked"),
					),
					shown: /execution_\w+: blocked\n$/,
				},
			]),
		]);
	});

	test("edge case: reads only the verification of the last round", async () => {
		await acceptEach("completed", [
			{
				name: "round 0 failed at the second command, and round 1 passed both",
				change: {
					alter: (directory: string) => {
						applyChange(
							directory,
							editEvidence(1, { from: "exit_code: 0", to: "exit_code: 1" }),
						);
						addRound(directory, { position: 0, round: 1, exitCode: 0 });
						addRound(directory, { position: 1, round: 1, exitCode: 0 });
					},
				},
				shown: /task_\w+: completed\nexecution_\w+: completed\n$/,
			},
			{
				name: "round 0 passed, and round 1 failed at the first command",
				change: {
					alter: (directory: string) => {
						addRound(directory, { position: 0, round: 1, exitCode: 1 });
						addRound(directory, { position: 1, round: 1, exitCode: 0 });
						applyChange(directory, setStatus("blocked"));
					},
				},
				shown: /execution_\w+: blocked\n$/,
			},
			{
				name: "round 2 ran only the first command, cut by a message",
				change: {
					alter: (directory: string) => {
						addRound(directory, { position: 0, round: 1, exitCode: 0 });
						addRound(directory, { position: 1, round: 1, exitCode: 0 });
						addRound(directory, { position: 0, round: 2, exitCode: 0 });
						applyChange(directory, setStatus("blocked"));
					},
				},
				shown: /execution_\w+: blocked\n$/,
			},
		]);
	});

	test("edge case: is absent while the execution runs", async () => {
		await acceptEach("completed", [
			{
				name: "the execution runs",
				change: running,
				shown: /execution_\w+: running\n$/,
				hidden: /execution_\w+: (completed|blocked)/,
			},
		]);
	});

	test("edge case: is completed with an empty verification list and an empty error", async () => {
		await acceptEach("available", [
			{
				name: "an empty verification list and an empty error",
				change: {
					alter: (directory: string) => {
						const id = idOf(pathOf(directory, "task"));
						applyChange(directory, editTask(verification, "verification: []"));
						writeExecution(directory, {
							id: executionId,
							lineList: [
								`task_id: ${id}`,
								"started_at: 1765094400000",
								"ended_at: 1765095240000",
							],
						});
						applyChange(directory, setStatus("completed"));
					},
				},
				shown: /task_\w+: completed\nexecution_\w+: completed\n$/,
			},
		]);
	});
});
