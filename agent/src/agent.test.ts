import assert from "node:assert/strict";
import { test } from "node:test";
import { KanthordError } from "@kanthord/contracts/src/error.ts";
import { ErrorCode } from "@kanthord/contracts/src/v1/agent.ts";
import type { RunInput } from "@kanthord/contracts/src/v1/platform.ts";
import { ContainerAgent, noOutput } from "./agent.ts";

const input: RunInput = {
	prompt: "Do the task.",
	llm: { model: "anthropic/claude-sonnet-4-6", thinking: "off", variables: [] },
};

const agentOf = (): ContainerAgent<undefined> =>
	new ContainerAgent({
		name: "kanthord-agent-unit-missing",
		image: "kanthord-agent-unit-missing",
		output: noOutput,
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

test("edge case: a run with an input that the container platform does not accept, a credential of another kind or a path outside /credential, is refused with error.agent.run.unsupported and the path of the issue", async () => {
	const agent = agentOf();
	await agent.start();
	const caseList = [
		{
			credential: { kind: "binding", path: "/credential/auth.json" },
			key: "kind",
		},
		{ credential: { kind: "file", path: "/work/auth.json" }, key: "path" },
	];
	for (const item of caseList) {
		const value = JSON.parse(
			JSON.stringify({
				...input,
				llm: { ...input.llm, credential: item.credential },
			}),
		);
		await assert.rejects(
			agent.run(value),
			(error: unknown) =>
				error instanceof KanthordError &&
				error.code === ErrorCode.runUnsupported &&
				JSON.stringify(error.detail) ===
					JSON.stringify({
						platform: "container",
						path: ["llm", "credential", item.key],
					}),
		);
	}
	await agent.stop();
});
