import assert from "node:assert/strict";
import { test } from "node:test";
import { KanthordError } from "@kanthord/contracts/src/error.ts";
import { ErrorCode } from "@kanthord/contracts/src/v1/agent.ts";
import type { RunInput } from "@kanthord/contracts/src/v1/platform.ts";
import { ContainerAgent, readNothing } from "./agent.ts";

const input: RunInput = {
	prompt: "Do the task.",
	llm: { model: "anthropic/claude-sonnet-4-6", variables: [] },
};

const agentOf = (): ContainerAgent<undefined> =>
	new ContainerAgent({
		name: "kanthord-agent-unit-missing",
		image: "kanthord-agent-unit-missing",
		read: readNothing,
	});

const isBusy = (error: unknown): boolean =>
	error instanceof KanthordError && error.code === ErrorCode.runBusy;

const isNotStarted = (error: unknown): boolean =>
	error instanceof KanthordError && error.code === ErrorCode.runNotStarted;

test("happy case: a started agent takes a run, and refuses a second run while the first is in flight with error.agent.run.busy", async () => {
	const agent = agentOf();
	await agent.start();
	const first = agent.run(input).catch(() => undefined);
	await assert.rejects(agent.run(input), isBusy);
	await first;
	await agent.stop();
});

test("edge case: a run before start(), after stop() and after a start() that follows stop() is refused with error.agent.run.not_started", async () => {
	const agent = agentOf();
	await assert.rejects(agent.run(input), isNotStarted);
	await agent.start();
	await agent.stop();
	await assert.rejects(agent.run(input), isNotStarted);
	await agent.start();
	await assert.rejects(agent.run(input), isNotStarted);
});
