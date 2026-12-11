import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { before, describe, test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import {
	type AgentProcess,
	agent,
	buildImage,
	closeInput,
	containerListOn,
	errorLineOf,
	eventListOf,
	isRunning,
	messageLineOf,
	partListOf,
	type RequestPart,
	requestListOf,
	runArgumentList,
	type Sandbox,
	type Step,
	sendInput,
	sessionFileListOf,
	startAgent,
	typeListOf,
	waitFor,
	waitForEvent,
	withSandbox,
} from "./support/agent.ts";

const agentRunLimit = 1;
const messageOption = "--message";
const lineLimit = 1024 * 1024;
const limitText = "a".repeat(lineLimit - JSON.stringify({ text: "" }).length);
const holdMillisecond = 3000;
const signalMillisecond = 100;
const firstText =
	"error.output.summary.empty\nerror.output.decision.missing_door";
const secondText = "error.output.remaining.malformed";
const firstAnswer = "I fixed the summary and the decision.";
const secondAnswer = "I fixed the remaining work.";

const shortStep: Step = { tool: "bash", input: { command: "sleep 3" } };
const longStep: Step = { tool: "bash", input: { command: "sleep 60" } };

const startMessageRun = (
	sandbox: Sandbox,
	optionList: string[] = [],
): AgentProcess =>
	startAgent(
		runArgumentList(sandbox, {
			runOptionList: [messageOption, ...optionList],
		}),
	);

const userTextListOf = (partList: RequestPart[]): string[] =>
	partList
		.filter((part) => part.role === "user" && part.type === "text")
		.map((part) => part.text);

const sessionTextOf = (sandbox: Sandbox): string =>
	sessionFileListOf(sandbox)
		.map((name) => readFileSync(join(sandbox.session, name), "utf8"))
		.join("\n");

const assertNoContainer = async (sandbox: Sandbox): Promise<void> => {
	assert.deepEqual(await containerListOn(sandbox), []);
};

describe("agent message", { concurrency: agentRunLimit }, () => {
	before(buildImage);

	test("happy case: a message during a tool call and a message after the settle reach the agent, and the agent run ends when the input closes", async () => {
		await withSandbox(
			[shortStep, { text: firstAnswer }, { text: secondAnswer }],
			async (sandbox) => {
				const agentRun = startMessageRun(sandbox);
				await waitForEvent(agentRun, "tool_execution_start");
				await sendInput(agentRun, messageLineOf(firstText));
				await waitForEvent(agentRun, "agent_settled");
				await sendInput(agentRun, messageLineOf(secondText));
				await waitForEvent(agentRun, "agent_settled", { count: 2 });
				closeInput(agentRun);
				const run = await agentRun.result;
				assert.equal(run.status, 0, run.stderr);
				assert.equal(run.stderr, "");
				const [, second, third] = requestListOf(sandbox).map(partListOf);
				const secondPartList = second ?? [];
				const resultAt = secondPartList.findIndex(
					(part) => part.type === "tool_result" && part.toolUseId === "toolu_1",
				);
				const firstAt = secondPartList.findIndex(
					(part) => part.role === "user" && part.text === firstText,
				);
				assert.ok(resultAt >= 0, "the request after the call holds its result");
				assert.ok(firstAt > resultAt, "the first message follows the result");
				assert.ok(!userTextListOf(secondPartList).includes(secondText));
				const thirdPartList = third ?? [];
				assert.deepEqual(thirdPartList.at(-2), {
					role: "assistant",
					type: "text",
					text: firstAnswer,
					toolUseId: "",
				});
				assert.equal(thirdPartList.at(-1)?.text, secondText);
				const eventList = eventListOf(run.stdout);
				assert.ok(
					typeListOf(eventList, "queue_update").some((event) =>
						JSON.stringify(event).includes(JSON.stringify(firstText)),
					),
					"a queue_update holds the first message",
				);
				const userEndList = typeListOf(eventList, "message_end").filter(
					(event) => event.message?.role === "user",
				);
				assert.equal(userEndList.length, 3);
				assert.equal(sessionFileListOf(sandbox).length, 1);
				const sessionText = sessionTextOf(sandbox);
				assert.ok(sessionText.includes(JSON.stringify(firstText)));
				assert.ok(sessionText.includes(JSON.stringify(secondText)));
				await assertNoContainer(sandbox);
			},
		);
	});

	test("edge case: two messages during one tool call enter in order, one in each request after the call, and the agent settles once", async () => {
		await withSandbox(
			[shortStep, { text: firstAnswer }, { text: secondAnswer }],
			async (sandbox) => {
				const agentRun = startMessageRun(sandbox);
				await waitForEvent(agentRun, "tool_execution_start");
				await sendInput(
					agentRun,
					`${messageLineOf(firstText)}${messageLineOf(secondText)}`,
				);
				closeInput(agentRun);
				const run = await agentRun.result;
				assert.equal(run.status, 0, run.stderr);
				const [, second, third] = requestListOf(sandbox).map(partListOf);
				assert.deepEqual(userTextListOf(second ?? []).slice(-1), [firstText]);
				assert.ok(!userTextListOf(second ?? []).includes(secondText));
				assert.equal(third?.at(-1)?.text, secondText);
				assert.equal(
					typeListOf(eventListOf(run.stdout), "agent_settled").length,
					1,
				);
			},
		);
	});

	test("edge case: the agent run ends at the settle when the input closes at once or during a tool call, and waits while the input stays open", async () => {
		await withSandbox(
			[{ text: "at once" }, shortStep, { text: "during" }, { text: "open" }],
			async (sandbox) => {
				const atOnce = startMessageRun(sandbox);
				closeInput(atOnce);
				const atOnceRun = await atOnce.result;
				assert.equal(atOnceRun.status, 0, atOnceRun.stderr);
				const during = startMessageRun(sandbox);
				await waitForEvent(during, "tool_execution_start");
				closeInput(during);
				const duringRun = await during.result;
				assert.equal(duringRun.status, 0, duringRun.stderr);
				const name = `kanthord-open-${sandbox.id}`;
				const open = startMessageRun(sandbox, ["--name", name]);
				await waitForEvent(open, "agent_settled");
				await sleep(holdMillisecond);
				assert.equal(await isRunning(name), true);
				closeInput(open);
				const openRun = await open.result;
				assert.equal(openRun.status, 0, openRun.stderr);
				assert.equal(requestListOf(sandbox).length, 4);
				await assertNoContainer(sandbox);
			},
		);
	});

	test("edge case: without the message option, a line on an open input reaches no request", async () => {
		await withSandbox([shortStep, { text: "done" }], async (sandbox) => {
			const agentRun = startAgent(runArgumentList(sandbox));
			await waitForEvent(agentRun, "tool_execution_start");
			await sendInput(agentRun, messageLineOf(firstText));
			const run = await agentRun.result;
			assert.equal(run.status, 0, run.stderr);
			const requestText = JSON.stringify(requestListOf(sandbox));
			assert.ok(!requestText.includes("missing_door"));
		});
	});

	test("edge case: a line that breaks the form ends the agent run with its number and no text, a long line ends it with the input open, and a blank line, a carriage return and a line of exactly the limit before its carriage return are accepted", async () => {
		const malformedList: (string | Buffer)[] = [
			"bad-line-json\n",
			'["bad-line-array"]\n',
			'{"text":"bad-line-key","kind":"note"}\n',
			'{"text":""}\n',
			'{"text":"   "}\n',
			Buffer.from([0x7b, 0xff, 0x7d, 0x0a]),
		];
		await withSandbox(
			[
				...malformedList.map(() => longStep),
				longStep,
				shortStep,
				{ text: "accepted" },
				{ text: "accepted at the limit" },
			],
			async (sandbox) => {
				for (const line of malformedList) {
					const agentRun = startMessageRun(sandbox);
					await waitForEvent(agentRun, "tool_execution_start");
					await sendInput(agentRun, "\n");
					await sendInput(agentRun, line);
					const run = await agentRun.result;
					assert.equal(run.status, 1, String(line));
					assert.equal(
						errorLineOf(run),
						'error.agent.message.malformed {"line":2}',
						String(line),
					);
				}
				const long = startMessageRun(sandbox);
				await waitForEvent(long, "tool_execution_start");
				await sendInput(long, "a".repeat(lineLimit + 1));
				const longRun = await long.result;
				assert.equal(longRun.status, 1, longRun.stderr);
				assert.equal(
					errorLineOf(longRun),
					`error.agent.message.too_large {"line":1,"limit":${lineLimit}}`,
				);
				const accepted = startMessageRun(sandbox);
				await waitForEvent(accepted, "tool_execution_start");
				const limitLine = JSON.stringify({ text: limitText });
				assert.equal(Buffer.byteLength(limitLine), lineLimit);
				await sendInput(
					accepted,
					`\n${JSON.stringify({ text: "crlf" })}\r\n${limitLine}\r\n`,
				);
				closeInput(accepted);
				const acceptedRun = await accepted.result;
				assert.equal(acceptedRun.status, 0, acceptedRun.stderr);
				const [beforeLast, last] = requestListOf(sandbox)
					.slice(-2)
					.map(partListOf);
				assert.deepEqual(userTextListOf(beforeLast ?? []).slice(-1), ["crlf"]);
				assert.ok(userTextListOf(last ?? []).at(-1) === limitText);
				assert.ok(
					!JSON.stringify(requestListOf(sandbox)).includes("bad-line-"),
				);
				await assertNoContainer(sandbox);
			},
		);
	});

	test("edge case: a stop while the agent waits for a message ends the agent run, and a line after it starts no turn", async () => {
		await withSandbox(
			[{ text: "waiting" }, { text: "waiting again" }],
			async (sandbox) => {
				const name = `kanthord-wait-${sandbox.id}`;
				const named = startMessageRun(sandbox, ["--name", name]);
				await waitForEvent(named, "agent_settled");
				const stop = await agent(["stop", name]);
				await sendInput(named, messageLineOf("kanthord-after-stop"));
				const namedRun = await named.result;
				assert.equal(stop.status, 0, stop.stderr);
				assert.equal(namedRun.status, 1, namedRun.stderr);
				assert.match(errorLineOf(namedRun), /^error\.agent\.prompt\.stopped/);
				const signaled = startMessageRun(sandbox);
				await waitForEvent(signaled, "agent_settled");
				signaled.child.kill("SIGTERM");
				await sleep(signalMillisecond);
				await sendInput(signaled, messageLineOf("kanthord-after-stop"));
				const signaledRun = await signaled.result;
				assert.equal(signaledRun.status, 1, signaledRun.stderr);
				assert.match(
					errorLineOf(signaledRun),
					/^error\.agent\.prompt\.stopped/,
				);
				assert.equal(requestListOf(sandbox).length, 2);
				assert.ok(
					!JSON.stringify(requestListOf(sandbox)).includes("after-stop"),
				);
				await assertNoContainer(sandbox);
			},
		);
	});

	test("edge case: a failed turn ends the agent run while the input is open, for the turn of a message and for a turn with a message in the queue", async () => {
		await withSandbox(
			[
				{ text: "first" },
				{ status: 400 },
				{ status: 400, delayMillisecond: holdMillisecond },
				{ text: "after the failure" },
			],
			async (sandbox) => {
				const agentRun = startMessageRun(sandbox);
				await waitForEvent(agentRun, "agent_settled");
				await sendInput(agentRun, messageLineOf(firstText));
				const run = await agentRun.result;
				assert.equal(run.status, 1, run.stderr);
				assert.match(errorLineOf(run), /^error\.agent\.prompt\.failed/);
				assert.equal(requestListOf(sandbox).length, 2);
				const queued = startMessageRun(sandbox);
				await waitFor(() => requestListOf(sandbox).length === 3);
				await sendInput(queued, messageLineOf(secondText));
				await waitForEvent(queued, "queue_update");
				closeInput(queued);
				const queuedRun = await queued.result;
				assert.equal(queuedRun.status, 1, queuedRun.stderr);
				assert.match(errorLineOf(queuedRun), /^error\.agent\.prompt\.failed/);
				assert.equal(requestListOf(sandbox).length, 3);
				await assertNoContainer(sandbox);
			},
		);
	});
});
