import assert from "node:assert/strict";
import { before, describe, test } from "node:test";
import { z } from "zod";
import {
	type AgentProcess,
	buildImage,
	closeInput,
	endOf,
	startAgent,
} from "./support/agent.ts";
import {
	keepFailedSandbox,
	runArgumentList,
	type Sandbox,
	type Step,
	sandboxOf,
} from "./support/sandbox.ts";
import {
	errorLineOf,
	eventListOf,
	lastTextOf,
	requestListOf,
	systemTextOf,
	typeListOf,
} from "./support/transcript.ts";

const agentRunLimit = 3;
const messageOption = "--message";
const finalText = "I did the task.";
const summaryText = "kanthord-summary of the work so far";
const retryLimit = 3;
const contextWindow = 1_000_000;
const longText = "kanthord long answer line\n".repeat(4000);
const nearContextUsage = { input: contextWindow - 10_000, output: 100 };
const summaryUsage = { input: 7000, output: 300 };
const summarySystemText = "You are a context summarization assistant.";

const overloadStep: Step = { status: 529, error: "overloaded_error" };
const longWriteStep: Step = {
	tool: "write",
	input: { path: "long.txt", content: longText },
};
const overflowStep: Step = {
	status: 400,
	message: `prompt is too long: ${contextWindow + 1} tokens > ${contextWindow} maximum`,
};

const modeList: string[][] = [[], [messageOption]];

const CompactionEnd = z.looseObject({
	type: z.literal("compaction_end"),
	reason: z.literal("threshold"),
	result: z.looseObject({
		summary: z.string(),
		usage: z.looseObject({ input: z.number(), output: z.number() }),
	}),
});

const OverflowCompactionEnd = z.looseObject({
	type: z.literal("compaction_end"),
	reason: z.literal("overflow"),
	willRetry: z.boolean(),
});

const startRun = (sandbox: Sandbox, optionList: string[]): AgentProcess => {
	const agentProcess = startAgent(
		runArgumentList(sandbox, { runOptionList: optionList }),
	);
	closeInput(agentProcess);
	return agentProcess;
};

describe("agent retry and compaction", { concurrency: agentRunLimit }, () => {
	before(buildImage);
	keepFailedSandbox();

	test("happy case: a request that fails with an overload is retried by pi, and the agent run completes, also with the input open for messages", async () => {
		for (const optionList of modeList) {
			await using sandbox = await sandboxOf([
				overloadStep,
				{ text: finalText },
			]);
			const run = await endOf(startRun(sandbox, optionList));
			assert.equal(run.status, 0, run.stderr);
			const eventList = eventListOf(run.stdout);
			assert.equal(lastTextOf(eventList), finalText);
			assert.equal(typeListOf(eventList, "auto_retry_start").length, 1);
			assert.equal(requestListOf(sandbox).length, 2);
		}
	});

	test("edge case: a request that fails with an overload after each retry of pi ends the agent run with the error code of a provider failure, also with the input open for messages", async () => {
		await Promise.all(
			modeList.map(async (optionList) => {
				await using sandbox = await sandboxOf(
					Array.from({ length: retryLimit + 1 }, () => overloadStep),
				);
				const run = await endOf(startRun(sandbox, optionList));
				assert.equal(run.status, 1, run.stderr);
				assert.match(errorLineOf(run), /^error\.agent\.provider\.failed/);
				assert.equal(
					typeListOf(eventListOf(run.stdout), "auto_retry_start").length,
					retryLimit,
				);
				assert.equal(requestListOf(sandbox).length, retryLimit + 1);
			}),
		);
	});

	test("edge case: a usage near the context of the model makes pi ask the model provider for a summary, and the agent run completes", async () => {
		await using sandbox = await sandboxOf([
			{ text: longText, usage: nearContextUsage },
			{ text: summaryText, usage: summaryUsage },
		]);
		const run = await endOf(startRun(sandbox, []));
		assert.equal(run.status, 0, run.stderr);
		const requestList = requestListOf(sandbox);
		assert.equal(requestList.length, 2);
		assert.match(systemTextOf(requestList[1]), new RegExp(summarySystemText));
		const [end, ...rest] = typeListOf(
			eventListOf(run.stdout),
			"compaction_end",
		);
		assert.deepEqual(rest, []);
		const compaction = CompactionEnd.parse(end);
		assert.match(compaction.result.summary, new RegExp(summaryText));
		assert.equal(compaction.result.usage.input, summaryUsage.input);
		assert.equal(compaction.result.usage.output, summaryUsage.output);
	});

	test("edge case: a request that fails with a context overflow makes pi compact and retry, and the agent run completes, also with the input open for messages", async () => {
		await Promise.all(
			modeList.map(async (optionList) => {
				await using sandbox = await sandboxOf([
					longWriteStep,
					overflowStep,
					{ text: summaryText },
					{ text: finalText },
				]);
				const run = await endOf(startRun(sandbox, optionList));
				assert.equal(run.status, 0, run.stderr);
				const eventList = eventListOf(run.stdout);
				assert.equal(lastTextOf(eventList), finalText);
				const [end, ...rest] = typeListOf(eventList, "compaction_end");
				assert.deepEqual(rest, []);
				assert.equal(OverflowCompactionEnd.parse(end).willRetry, true);
				assert.equal(requestListOf(sandbox).length, 4);
			}),
		);
	});

	test("edge case: a request that fails with a context overflow and leaves pi nothing to compact ends the agent run with the error code of a failed prompt, and not of a provider failure, and the error of the model provider, also with the input open for messages", async () => {
		await Promise.all(
			modeList.map(async (optionList) => {
				await using sandbox = await sandboxOf([overflowStep]);
				const run = await endOf(startRun(sandbox, optionList));
				assert.equal(run.status, 1, run.stderr);
				assert.match(errorLineOf(run), /^error\.agent\.prompt\.failed/);
				assert.match(errorLineOf(run), /prompt is too long/);
				assert.equal(requestListOf(sandbox).length, 1);
			}),
		);
	});
});
