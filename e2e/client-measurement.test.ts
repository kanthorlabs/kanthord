import assert from "node:assert/strict";
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { before, describe, test } from "node:test";
import {
	buildImage,
	endOf,
	holdCommandOf,
	pauseCommandOf,
	runClient,
	Wait,
} from "./support/agent.ts";
import {
	bashStepOf,
	type ClientSetup,
	commitStep,
	doneStep,
	editUnderLock,
	errorOf,
	fileBindingOf,
	finishedOutput,
	helloStep,
	lineListOf,
	numberOf,
	outcomeListOf,
	outputPath,
	outputStep,
	recordListOf,
	runtimeOf,
	runtimePathOf,
	setupOf,
	shortTiming,
	startRun,
	validate,
	waitForMarker,
	writeTask,
} from "./support/client.ts";
import { brokenOutput } from "./support/client-run.ts";
import {
	editConfig,
	expireClientLock,
	llmOf,
	measurementOf,
	sonnetPrice,
	type TurnUsage,
} from "./support/measurement.ts";
import {
	containerListOn,
	keepFailedSandbox,
	type Step,
	sandboxOf,
} from "./support/sandbox.ts";
import { githubToken } from "./support/secret-case.ts";
import { requestListOf } from "./support/transcript.ts";

const clientRunLimit = 1;
const firstTaskId = "task_01M97XEYRA9D1B7D0JV2Y94561";
const secondTaskId = "task_01M97XEYRA9D1B7D0JV2Y94562";
const thirdTaskId = "task_01M97XEYRA9D1B7D0JV2Y94563";
const httpsBinding = "https://github.com/kanthorlabs/example.git#main";
const helloCommand = "test -f hello.txt";
const commitCommand = "git add -A && git commit --quiet --message work";
const keyPath = "/tmp/key.txt";
const agentMarker = "agent-marker";
const agentMarkerStep = bashStepOf(holdCommandOf(`/output/${agentMarker}`));
const freeModel = "vercel-ai-gateway/nvidia/nemotron-3.5-lightning-free";
const freeKeyVariable = "AI_GATEWAY_API_KEY";
const contextWindow = 1_000_000;
const longText = "kanthord long answer line\n".repeat(4000);
const deadlineDistance = 30_000;
const statusByName = { blocked: -1, completed: 3 };
const noCorrection = { output: 0, state: 0 };
const cutLine = '{"type":"turn_end","message":{"role":"assistant","usage":{"in';
const sessionStdout = "/proc/$PPID/fd/1";
const largestLine = JSON.stringify({
	type: "turn_end",
	message: {
		role: "assistant",
		usage: {
			input: Number.MAX_SAFE_INTEGER,
			output: 0,
			cacheRead: 0,
			cacheWrite: 0,
			totalTokens: 0,
			cost: { total: 0 },
		},
	},
});
const pastSumStep = bashStepOf(
	`printf '%s\\n%s\\n' '${largestLine}' '${largestLine}' > ${sessionStdout}`,
);

const usageOf = (input: number, output: number): TurnUsage => ({
	input,
	output,
	cacheRead: 0,
	cacheWrite: 0,
});

const stepUsageOf = (usage: TurnUsage) => ({ ...usage });

const outputStepOf = (content: string): Step => ({
	tool: "write",
	input: { path: outputPath, content },
});

const firstUsage: TurnUsage = { ...usageOf(1200, 80), cacheWrite: 3000 };
const secondUsage: TurnUsage = {
	input: 40,
	output: 150,
	cacheRead: 3000,
	cacheWrite: 400,
};
const thirdUsage: TurnUsage = { ...usageOf(10, 20), cacheRead: 3400 };

const executionOf = (setup: ClientSetup, taskId: string): string => {
	const record = recordListOf(setup.root, "execution").find((item) =>
		item.includes(`\ntask_id: ${taskId}\n`),
	);
	assert.ok(record, `no execution of ${taskId}`);
	return record;
};

const executionIdOf = (record: string): string =>
	record.split("\nid: ")[1]?.split("\n")[0] ?? "";

const eventFileOf = (setup: ClientSetup, record: string): string =>
	join(setup.client, "execution", executionIdOf(record), "event.jsonl");

const detailOf = (record: string): Record<string, number> =>
	JSON.parse(errorOf(record).split("\n")[1] ?? "{}");

const setupWith = (setup: ClientSetup, idList: string[]): ClientSetup => {
	for (const id of idList) {
		writeTask(setup.root, {
			id,
			binding: fileBindingOf(setup),
			verification: [helloCommand],
		});
	}
	return setup;
};

const runOf = (setup: ClientSetup, env: Record<string, string> = {}) =>
	runClient(["run", "--config", setup.config], { env });

describe("client measurement", { concurrency: clientRunLimit }, () => {
	before(buildImage);
	keepFailedSandbox();

	test("happy case: the execution holds the tokens, the cost and the turns of the model, and the tool calls, with a failed and a refused call, as the event lines of its agent give them", async () => {
		await using sandbox = await sandboxOf([
			{
				toolList: [
					{
						tool: "write",
						input: { path: keyPath, content: `token=${githubToken}\n` },
					},
					helloStep,
				],
				usage: stepUsageOf(firstUsage),
			},
			{
				toolList: [
					{ tool: "read", input: { path: keyPath } },
					bashStepOf(`${commitCommand} && exit 3`),
					outputStep,
				],
				usage: stepUsageOf(secondUsage),
			},
			{ text: "done", usage: stepUsageOf(thirdUsage) },
		]);
		const setup = setupWith(setupOf(sandbox), [firstTaskId]);
		const result = await runOf(setup);
		assert.equal(result.status, 0, result.stderr);
		assert.equal(outcomeListOf(result)[0]?.outcome, "completed");
		const execution = executionOf(setup, firstTaskId);
		assert.deepEqual(measurementOf(execution), {
			llm: llmOf([firstUsage, secondUsage, thirdUsage], sonnetPrice),
			tool: { call: 5, failed: 1, refused: 1 },
			correction: noCorrection,
		});
		const validated = await validate(setup.root);
		assert.equal(validated.status, 0, validated.stdout);
	});

	test("edge case: an execution that reaches its limit of cost is stopped, ends with the limit and the cost, holds its measurement, and its task is blocked", async () => {
		const limit = 0.01;
		await using sandbox = await sandboxOf([
			{ ...helloStep, usage: { input: 10_000, output: 10 } },
			bashStepOf(pauseCommandOf(30)),
			doneStep,
		]);
		const setup = setupWith(setupOf(sandbox), [firstTaskId]);
		editConfig(setup, { cost_limit_usd: limit });
		const result = await runOf(setup);
		assert.equal(result.status, 0, result.stderr);
		assert.equal(outcomeListOf(result)[0]?.outcome, "blocked");
		const execution = executionOf(setup, firstTaskId);
		assert.equal(
			errorOf(execution).split("\n")[0],
			"error.execution.limit.cost",
		);
		const detail = detailOf(execution);
		assert.equal(detail.limit, limit);
		assert.ok((detail.cost ?? 0) >= limit, JSON.stringify(detail));
		assert.ok(measurementOf(execution)?.llm, execution);
		assert.ok(requestListOf(sandbox).length <= 2);
		assert.equal(
			runtimeOf(setup.root, firstTaskId).status,
			statusByName.blocked,
		);
		const validated = await validate(setup.root);
		assert.equal(validated.status, 0, validated.stdout);
	});

	test("edge case: a limit of cost for a model with no price is refused before any request, and the same model with no limit gets past the check", async () => {
		await using sandbox = await sandboxOf([
			helloStep,
			commitStep,
			outputStep,
			doneStep,
		]);
		const setup = setupWith(setupOf(sandbox), [firstTaskId]);
		const env = { [freeKeyVariable]: "kanthord-made-up-key" };
		editConfig(setup, {
			model: freeModel,
			variables: [freeKeyVariable],
			cost_limit_usd: 1,
		});
		const refused = await runOf(setup, env);
		assert.equal(refused.status, 0, refused.stderr);
		const execution = executionOf(setup, firstTaskId);
		assert.equal(
			errorOf(execution),
			`error.agent.model.unpriced\n${JSON.stringify({ model: `${freeModel}:off` })}`,
		);
		assert.equal(requestListOf(sandbox).length, 0);
		setupWith(setup, [secondTaskId]);
		editConfig(setup, { cost_limit_usd: undefined });
		const passed = await runOf(setup, env);
		assert.equal(passed.status, 0, passed.stderr);
		assert.deepEqual(
			outcomeListOf(passed).map((line) => line.outcome),
			["completed"],
		);
		assert.equal(errorOf(executionOf(setup, secondTaskId)), "");
	});

	test("edge case: a limit of cost that is not a number above 0 is refused at the start of the client", async () => {
		await using sandbox = await sandboxOf([]);
		const setup = setupWith(setupOf(sandbox), [firstTaskId]);
		for (const value of [0, -1, "1"]) {
			editConfig(setup, { cost_limit_usd: value });
			const result = await runOf(setup);
			assert.equal(result.status, 1, String(value));
			assert.deepEqual(lineListOf(result.stderr), [
				`${setup.config}: error.client.config.invalid {"path":["llm","cost_limit_usd"]}`,
			]);
		}
	});

	test("edge case: a client that starts again after a SIGKILL measures the execution that it left from the event lines that reached its file, and skips an empty line and a cut line", async () => {
		await using sandbox = await sandboxOf([
			{ ...helloStep, usage: stepUsageOf(firstUsage) },
			agentMarkerStep,
		]);
		const setup = setupWith(setupOf(sandbox, shortTiming), [firstTaskId]);
		const client = startRun(setup);
		await waitForMarker(setup, agentMarker, { source: client });
		const eventFile = eventFileOf(setup, executionOf(setup, firstTaskId));
		const wait = new Wait({ source: client });
		while (!readFileSync(eventFile, "utf8").includes('"type":"turn_end"')) {
			await wait.next();
		}
		client.child.kill("SIGKILL");
		await client.result;
		appendFileSync(eventFile, `\n\n${cutLine}`);
		expireClientLock(setup);
		const again = await startRun(setup).result;
		assert.equal(again.status, 0, again.stderr);
		const execution = executionOf(setup, firstTaskId);
		assert.equal(
			errorOf(execution).split("\n")[0],
			"error.execution.heartbeat.lost",
		);
		assert.deepEqual(measurementOf(execution), {
			llm: llmOf([firstUsage], sonnetPrice),
			tool: { call: 1, failed: 0, refused: 0 },
		});
		const validated = await validate(setup.root);
		assert.equal(validated.status, 0, validated.stdout);
		assert.deepEqual(await containerListOn(sandbox), []);
	});

	test("edge case: an execution with no number of its event lines, because it ends before its agent starts or because its lines add up past what a measurement holds, still holds the corrections of its worker, and a client that starts again closes such an execution with no measurement", async () => {
		await using sandbox = await sandboxOf([
			{ toolList: [pastSumStep, helloStep, outputStep] },
			commitStep,
			doneStep,
			pastSumStep,
			agentMarkerStep,
		]);
		const setup = setupOf(sandbox, shortTiming);
		writeTask(setup.root, {
			id: firstTaskId,
			binding: httpsBinding,
			verification: [helloCommand],
		});
		setupWith(setup, [secondTaskId, thirdTaskId]);
		const client = startRun(setup);
		await waitForMarker(setup, agentMarker, { source: client });
		const eventFile = eventFileOf(setup, executionOf(setup, thirdTaskId));
		const wait = new Wait({ source: client });
		while (!readFileSync(eventFile, "utf8").includes(largestLine)) {
			await wait.next();
		}
		client.child.kill("SIGKILL");
		await client.result;
		expireClientLock(setup);
		const again = await startRun(setup).result;
		assert.equal(again.status, 0, again.stderr);
		const refused = executionOf(setup, firstTaskId);
		assert.ok(
			errorOf(refused).startsWith("error.repository.protocol.refused\n"),
			errorOf(refused),
		);
		assert.deepEqual(measurementOf(refused), { correction: noCorrection });
		const closed = executionOf(setup, secondTaskId);
		assert.equal(errorOf(closed), "");
		assert.deepEqual(measurementOf(closed), { correction: noCorrection });
		assert.equal(
			runtimeOf(setup.root, secondTaskId).status,
			statusByName.completed,
		);
		const left = executionOf(setup, thirdTaskId);
		assert.equal(
			errorOf(left).split("\n")[0],
			"error.execution.heartbeat.lost",
		);
		assert.equal(measurementOf(left), undefined);
		const validated = await validate(setup.root);
		assert.equal(validated.status, 0, validated.stdout);
		assert.deepEqual(await containerListOn(sandbox), []);
	});

	test("edge case: a worker that is alive closes an execution at its limit of time itself, before the deadline and with its measurement, and its task is blocked", async () => {
		await using sandbox = await sandboxOf([agentMarkerStep]);
		const setup = setupWith(setupOf(sandbox, shortTiming), [firstTaskId]);
		const client = startRun(setup);
		await waitForMarker(setup, agentMarker, { source: client });
		const runtimePath = runtimePathOf(setup.root, firstTaskId);
		const deadline = Date.now() + deadlineDistance;
		await editUnderLock(dirname(runtimePath), [
			{
				path: runtimePath,
				edit: (text) =>
					JSON.stringify({ ...JSON.parse(text), visible_at: deadline }),
			},
		]);
		const result = await endOf(client);
		assert.equal(result.status, 0, result.stderr);
		assert.equal(outcomeListOf(result)[0]?.outcome, "blocked");
		const execution = executionOf(setup, firstTaskId);
		assert.deepEqual(JSON.parse(errorOf(execution).split("\n")[1] ?? "{}"), {
			visible_at: deadline,
		});
		assert.equal(
			errorOf(execution).split("\n")[0],
			"error.execution.limit.time",
		);
		assert.ok((numberOf(execution, "ended_at") ?? deadline) < deadline);
		const measurement = measurementOf(execution);
		assert.equal(measurement?.llm?.turn, 2);
		assert.deepEqual(measurement?.tool, { call: 1, failed: 1, refused: 0 });
		assert.equal(
			runtimeOf(setup.root, firstTaskId).status,
			statusByName.blocked,
		);
		const validated = await validate(setup.root);
		assert.equal(validated.status, 0, validated.stdout);
	});

	test("edge case: an execution counts each correction of its output file and of a change that is not committed", async () => {
		await using sandbox = await sandboxOf([
			outputStepOf(brokenOutput),
			doneStep,
			helloStep,
			commitStep,
			outputStepOf(finishedOutput),
			doneStep,
			helloStep,
			outputStepOf(finishedOutput),
			doneStep,
			commitStep,
			doneStep,
		]);
		const setup = setupWith(setupOf(sandbox), [firstTaskId, secondTaskId]);
		const result = await runOf(setup);
		assert.equal(result.status, 0, result.stderr);
		assert.deepEqual(
			outcomeListOf(result).map((line) => line.outcome),
			["completed", "completed"],
		);
		const caseList = [
			{ taskId: firstTaskId, correction: { output: 1, state: 0 } },
			{ taskId: secondTaskId, correction: { output: 0, state: 1 } },
		];
		for (const item of caseList) {
			assert.deepEqual(
				measurementOf(executionOf(setup, item.taskId))?.correction,
				item.correction,
				item.taskId,
			);
		}
		const validated = await validate(setup.root);
		assert.equal(validated.status, 0, validated.stdout);
	});

	test("edge case: the request for a summary of a compaction adds to the tokens and the cost, and not to the turns", async () => {
		const nearUsage = usageOf(contextWindow - 10_000, 100);
		const summaryUsage = usageOf(7000, 300);
		const workUsage = usageOf(1, 1);
		await using sandbox = await sandboxOf([
			{ toolList: [helloStep, outputStep], usage: stepUsageOf(workUsage) },
			{ ...commitStep, usage: stepUsageOf(workUsage) },
			{ text: longText, usage: stepUsageOf(nearUsage) },
			{ text: "kanthord summary", usage: stepUsageOf(summaryUsage) },
		]);
		const setup = setupWith(setupOf(sandbox), [firstTaskId]);
		const result = await runOf(setup);
		assert.equal(result.status, 0, result.stderr);
		assert.equal(outcomeListOf(result)[0]?.outcome, "completed");
		assert.equal(requestListOf(sandbox).length, 4);
		const execution = executionOf(setup, firstTaskId);
		assert.ok(existsSync(eventFileOf(setup, execution)));
		assert.deepEqual(measurementOf(execution)?.llm, {
			...llmOf([workUsage, workUsage, nearUsage, summaryUsage], sonnetPrice),
			turn: 3,
		});
	});
});
