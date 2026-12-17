import assert from "node:assert/strict";
import { before, describe, test } from "node:test";
import { buildImage, pauseCommandOf, runClient } from "./support/agent.ts";
import {
	bashStepOf,
	fileBindingOf,
	helloStep,
	outcomeListOf,
	outputStep,
	recordListOf,
	setupOf,
	writeTask,
} from "./support/client.ts";
import {
	llmOf,
	measurementOf,
	sonnetPrice,
	type TurnUsage,
} from "./support/measurement.ts";
import { keepFailedSandbox, sandboxOf } from "./support/sandbox.ts";
import { requestListOf } from "./support/transcript.ts";

const taskId = "task_01M97XEYRA9D1B7D0JV2Y94571";
const commitCommand = "git add -A && git commit --quiet --message work";
const longCommandSecond = 285;

const usageOf = (input: number, output: number): TurnUsage => ({
	input,
	output,
	cacheRead: 0,
	cacheWrite: 0,
});

describe("client measurement of a cache warming request", () => {
	before(buildImage);
	keepFailedSandbox();

	test("happy case: the request that pi sends during one long command to keep the prompt cache warm adds to the tokens and the cost, and not to the turns", async () => {
		const workUsage = usageOf(10, 10);
		const contextUsage = usageOf(100_000, 20);
		const warmUsage = usageOf(7000, 1);
		const doneUsage = usageOf(20, 5);
		await using sandbox = await sandboxOf([
			{ toolList: [helloStep, outputStep], usage: workUsage },
			{
				...bashStepOf(
					`${commitCommand} && ${pauseCommandOf(longCommandSecond)}`,
				),
				usage: contextUsage,
			},
			{ text: "warm", usage: warmUsage },
			{ text: "done", usage: doneUsage },
		]);
		const setup = setupOf(sandbox);
		writeTask(setup.root, {
			id: taskId,
			binding: fileBindingOf(setup),
			verification: ["test -f hello.txt"],
		});
		const result = await runClient(["run", "--config", setup.config]);
		assert.equal(result.status, 0, result.stderr);
		assert.equal(outcomeListOf(result)[0]?.outcome, "completed");
		assert.equal(requestListOf(sandbox).length, 4);
		const [execution] = recordListOf(setup.root, "execution");
		assert.deepEqual(measurementOf(execution ?? "")?.llm, {
			...llmOf([workUsage, contextUsage, warmUsage, doneUsage], sonnetPrice),
			turn: 3,
		});
	});
});
