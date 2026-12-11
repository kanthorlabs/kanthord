import assert from "node:assert/strict";
import {
	mkdirSync,
	mkdtempSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { before, describe, test } from "node:test";
import {
	agent,
	buildImage,
	type Event,
	errorLineOf,
	eventListOf,
	lastTextOf,
	type Run,
	runArgumentList,
	runContract,
	SessionHeader,
	type Step,
	signalSessionEntry,
	startAgent,
	totalTokenKey,
	typeListOf,
	Usage,
	waitForFile,
	withSandbox,
} from "./support/agent.ts";

const agentRunLimit = 1;
const outputPath = "/work/output.md";
const price = { input: 3, output: 15 };
const costTolerance = 1e-12;
const millionToken = 1_000_000;
const outputFileLimit = 1024 * 1024;
const streamMarker = "kanthord-stream";
const forgedCode = "error.agent.prompt.stopped";
const forgeByteCount = 64 * 1024 * 1024;
const heapLimitOption = "--max-old-space-size=32";
const sessionStderr = "/proc/$PPID/fd/2";
const forgeFlood = `head -c ${forgeByteCount} /dev/zero | tr '\\0' a > ${sessionStderr}`;
const forgeLoop = `target=${sessionStderr}; setsid sh -c "while true; do printf '\\n${forgedCode}\\n' > $target; done" > /dev/null 2>&1 < /dev/null &`;
const freeModel = "vercel-ai-gateway/nvidia/nemotron-3.5-lightning-free";
const freeKeyVariable = "AI_GATEWAY_API_KEY";

const finishedOutput = [
	"---",
	"version: 1",
	"---",
	"",
	"## Summary",
	"",
	'Added `GET /health`. It answers 200 with `{"status":"ok"}` and needs no token.',
	"",
	"## Decision",
	"",
	"- one-way: `/health` is a public path. It needs no token.",
	"- two-way: The handler is in `server/src/health.ts`, next to the other routes.",
	"",
	"## Remaining",
	"",
	"## Blocker",
	"",
	"## Suggestion",
	"",
	"- Add `/health` to the check of the deployment.",
	"",
].join("\n");

interface TurnUsage {
	input: number;
	output: number;
	totalToken: number;
	cost: number;
}

const turnUsageListOf = (eventList: Event[]): TurnUsage[] =>
	typeListOf(eventList, "turn_end").map((event) => {
		const usage = Usage.parse(event.message?.usage);
		return {
			input: usage.input,
			output: usage.output,
			totalToken: usage[totalTokenKey],
			cost: usage.cost.total,
		};
	});

const costOf = (input: number, output: number): number =>
	(input * price.input + output * price.output) / millionToken;

const assertCloseTo = (actual: number, expected: number): void => {
	assert.ok(
		Math.abs(actual - expected) < costTolerance,
		`${actual} is not ${expected}`,
	);
};

const codeListOf = (run: Run): string[] =>
	run.stderr
		.split("\n")
		.filter((line) => line !== "")
		.map((line) => line.split(" ")[0] ?? "");

const withDirectory = async (
	use: (directory: string) => Promise<void>,
): Promise<void> => {
	const directory = mkdtempSync(join(tmpdir(), "kanthord-output-"));
	try {
		await use(directory);
	} finally {
		rmSync(directory, { recursive: true, force: true });
	}
};

const validateText = async (directory: string, text: string): Promise<Run> => {
	const name = `output-${Math.random()}.md`;
	writeFileSync(join(directory, name), text);
	return runContract(["validate-output", directory, name]);
};

const outputOf = (sectionByName: Record<string, string>): string =>
	[
		"---",
		"version: 1",
		"---",
		"",
		...["summary", "decision", "remaining", "blocker", "suggestion"].flatMap(
			(name) => {
				const content = sectionByName[name] ?? "";
				const heading = `## ${name.charAt(0).toUpperCase()}${name.slice(1)}`;
				return content === "" ? [heading, ""] : [heading, "", content, ""];
			},
		),
	].join("\n");

const sleepStepOf = (marker: string): Step => ({
	tool: "bash",
	input: { command: `touch /work/${marker} && sleep 60` },
});

describe("agent output", { concurrency: agentRunLimit }, () => {
	before(buildImage);

	test("happy case: an agent run prints the events of pi as JSON lines with the usage of each turn, and its output file is finished", async () => {
		const usageList = [
			{ input: 101, output: 11 },
			{ input: 202, output: 22 },
			{ input: 303, output: 33 },
		];
		const finalText = "I added GET /health.";
		await withSandbox(
			[
				{
					tool: "bash",
					input: { command: "echo checked" },
					usage: usageList[0],
				},
				{
					tool: "write",
					input: { path: outputPath, content: finishedOutput },
					usage: usageList[1],
				},
				{ text: finalText, usage: usageList[2] },
			],
			async (sandbox) => {
				const run = await agent(
					runArgumentList(sandbox, {
						prompt: `Add GET /health, and write the output file to ${outputPath}.`,
					}),
				);
				assert.equal(run.status, 0, run.stderr);
				assert.equal(run.stderr, "");
				const eventList = eventListOf(run.stdout);
				SessionHeader.parse(eventList[0]);
				const startList = typeListOf(eventList, "tool_execution_start");
				const endList = typeListOf(eventList, "tool_execution_end");
				assert.deepEqual(
					startList.map((event) => [event.toolCallId, event.toolName]),
					[
						["toolu_1", "bash"],
						["toolu_2", "write"],
					],
				);
				assert.deepEqual(
					endList.map((event) => [
						event.toolCallId,
						event.isError,
						typeof event.durationMs,
					]),
					[
						["toolu_1", false, "number"],
						["toolu_2", false, "number"],
					],
				);
				const turnUsageList = turnUsageListOf(eventList);
				assert.equal(turnUsageList.length, usageList.length);
				for (const [position, turnUsage] of turnUsageList.entries()) {
					const sent = usageList[position] ?? { input: 0, output: 0 };
					assert.equal(turnUsage.input, sent.input);
					assert.equal(turnUsage.output, sent.output);
					assert.equal(turnUsage.totalToken, sent.input + sent.output);
					assertCloseTo(turnUsage.cost, costOf(sent.input, sent.output));
				}
				assert.deepEqual(eventList.at(-1), {
					type: "agent_settled",
					aborted: false,
				});
				assert.equal(lastTextOf(eventList), finalText);
				const check = await runContract([
					"validate-output",
					sandbox.work,
					"output.md",
				]);
				assert.equal(check.status, 0, check.stderr);
				assert.equal(check.stdout, "finished\n");
				assert.equal(check.stderr, "");
			},
		);
	});

	test("edge case: a command that streams its output gives each tool_execution_update of pi, and a line ends only at a line feed", async () => {
		await withSandbox(
			[
				{
					tool: "bash",
					input: {
						command: `printf '${streamMarker}-1 \\342\\200\\250 \\342\\200\\251 end\\n'; sleep 0.5; printf '${streamMarker}-2\\n'`,
					},
				},
				{ text: "done" },
			],
			async (sandbox) => {
				const run = await agent(runArgumentList(sandbox));
				assert.equal(run.status, 0, run.stderr);
				assert.ok(run.stdout.includes("\u2028"), "a raw U+2028 in a line");
				const eventList = eventListOf(run.stdout);
				const updateText = JSON.stringify(
					typeListOf(eventList, "tool_execution_update"),
				);
				assert.ok(updateText.includes(`${streamMarker}-1`), updateText);
				assert.ok(updateText.includes(`${streamMarker}-2`), updateText);
				for (const type of [
					"agent_start",
					"turn_start",
					"message_start",
					"message_update",
					"message_end",
					"tool_execution_start",
					"tool_execution_end",
					"turn_end",
					"agent_end",
					"agent_settled",
				]) {
					assert.ok(typeListOf(eventList, type).length > 0, type);
				}
			},
		);
	});

	test("edge case: validate-output refuses an output file that breaks the schema, with one error code for each break", async () => {
		await withDirectory(async (directory) => {
			const caseList = [
				{
					text: finishedOutput.replace("---\nversion: 1\n---\n\n", ""),
					code: "error.output.frontmatter.missing",
					detail: "",
				},
				{
					text: finishedOutput.replace(
						"version: 1\n",
						"version: 1\nclaim: done\n",
					),
					code: "error.output.column.unknown",
					detail: '{"column":"claim"}',
				},
				{
					text: finishedOutput.replace(
						"version: 1\n",
						"version: 1\nverdict: 1\n",
					),
					code: "error.output.column.unknown",
					detail: '{"column":"verdict"}',
				},
				{
					text: finishedOutput.replace("## Blocker\n\n", ""),
					code: "error.output.blocker.missing_section",
					detail: "",
				},
				{
					text: outputOf({ summary: "" }),
					code: "error.output.summary.empty",
					detail: "",
				},
				{
					text: outputOf({
						summary: "Done.",
						decision: "- one-way: a public path.\n- The handler is new.",
					}),
					code: "error.output.decision.missing_door",
					detail: "",
				},
				{
					text: outputOf({
						summary: "Done.",
						decision: "- one-way:",
					}),
					code: "error.output.decision.missing_door",
					detail: "",
				},
				{
					text: outputOf({
						summary: "Done.",
						decision: "one-way: a public path.",
					}),
					code: "error.output.decision.not_a_list",
					detail: "",
				},
				{
					text: finishedOutput.replace("version: 1", "version: 2"),
					code: "error.output.version.unsupported",
					detail: '{"version":2}',
				},
			];
			for (const item of caseList) {
				const run = await validateText(directory, item.text);
				assert.equal(run.status, 1, item.code);
				assert.equal(run.stdout, "incorrect\n", item.code);
				assert.deepEqual(codeListOf(run), [item.code]);
				assert.ok(run.stderr.includes(item.detail), run.stderr);
			}
		});
	});

	test("edge case: validate-output refuses a missing file, a symbolic link, a path that is not a regular file and a file over 1 MiB", async () => {
		await withDirectory(async (directory) => {
			const valid = join(directory, "valid.md");
			writeFileSync(valid, finishedOutput);
			symlinkSync(valid, join(directory, "link.md"));
			mkdirSync(join(directory, "folder.md"));
			const base = Buffer.byteLength(outputOf({ summary: "a" })) - 1;
			const padding = "a".repeat(outputFileLimit - base);
			const limitText = outputOf({ summary: padding });
			assert.equal(Buffer.byteLength(limitText), outputFileLimit);
			writeFileSync(join(directory, "limit.md"), limitText);
			writeFileSync(
				join(directory, "large.md"),
				outputOf({ summary: `${padding}a` }),
			);
			const caseList = [
				{ name: "missing.md", code: "error.output.file.missing" },
				{ name: "link.md", code: "error.output.file.symbolic_link" },
				{ name: "folder.md", code: "error.output.file.not_a_file" },
				{ name: "large.md", code: "error.output.file.too_large" },
			];
			for (const item of caseList) {
				const run = await runContract([
					"validate-output",
					directory,
					item.name,
				]);
				assert.equal(run.status, 1, item.name);
				assert.equal(run.stdout, "incorrect\n", item.name);
				assert.deepEqual(codeListOf(run), [item.code]);
			}
			const limit = await runContract([
				"validate-output",
				directory,
				"limit.md",
			]);
			assert.equal(limit.status, 0, limit.stderr);
			assert.equal(limit.stdout, "finished\n");
		});
	});

	test("edge case: an agent run that does not end normally ends its lines and gives its error line", async () => {
		await withSandbox(
			[{ status: 400 }, sleepStepOf("marker-1"), sleepStepOf("marker-2")],
			async (sandbox) => {
				const failed = await agent(runArgumentList(sandbox));
				assert.equal(failed.status, 1);
				assert.match(errorLineOf(failed), /^error\.agent\.prompt\.failed/);
				SessionHeader.parse(eventListOf(failed.stdout)[0]);
				const stoppedRun = startAgent(runArgumentList(sandbox));
				await waitForFile(join(sandbox.work, "marker-1"));
				stoppedRun.child.kill("SIGTERM");
				const stopped = await stoppedRun.result;
				assert.equal(stopped.status, 1);
				assert.match(errorLineOf(stopped), /^error\.agent\.prompt\.stopped/);
				assert.deepEqual(eventListOf(stopped.stdout).at(-1), {
					type: "agent_settled",
					aborted: true,
				});
				const name = `kanthord-run-${sandbox.id}`;
				const killedRun = startAgent(
					runArgumentList(sandbox, { runOptionList: ["--name", name] }),
				);
				await waitForFile(join(sandbox.work, "marker-2"));
				const freeze = await signalSessionEntry(name, "STOP");
				assert.equal(freeze.status, 0, freeze.stderr);
				const stop = await agent(["stop", name]);
				assert.equal(stop.status, 0, stop.stderr);
				const killed = await killedRun.result;
				assert.equal(killed.status, 1);
				assert.match(errorLineOf(killed), /^error\.container\.command\.killed/);
				const killedList = eventListOf(killed.stdout);
				SessionHeader.parse(killedList[0]);
				assert.deepEqual(typeListOf(killedList, "agent_settled"), []);
			},
		);
	});

	test("edge case: a model with no price gives the tokens of each turn and a cost of 0", async () => {
		await withSandbox(
			[
				{
					tool: "bash",
					input: { command: "echo free" },
					usage: { input: 7, output: 3 },
				},
				{ text: "done", usage: { input: 9, output: 4 } },
			],
			async (sandbox) => {
				const run = await agent(
					runArgumentList(sandbox, {
						model: freeModel,
						variables: [freeKeyVariable],
					}),
					{ env: { [freeKeyVariable]: "kanthord-made-up-key" } },
				);
				assert.equal(run.status, 0, run.stderr);
				assert.deepEqual(turnUsageListOf(eventListOf(run.stdout)), [
					{ input: 7, output: 3, totalToken: 10, cost: 0 },
					{ input: 9, output: 4, totalToken: 13, cost: 0 },
				]);
			},
		);
	});

	test("edge case: each output verdict that is not finished comes by the fixed order", async () => {
		await withDirectory(async (directory) => {
			const caseList = [
				{
					text: outputOf({ summary: "Read the routes.", blocker: "A ruling." }),
					verdict: "blocker",
				},
				{
					text: outputOf({ summary: "Half done.", remaining: "- The test." }),
					verdict: "remaining",
				},
				{
					text: outputOf({
						summary: "Read the routes.",
						remaining: "- The handler.",
						blocker: "A ruling.",
					}),
					verdict: "blocker",
				},
				{
					text: outputOf({ summary: "Done.", suggestion: "- A follow-up." }),
					verdict: "finished",
				},
			];
			for (const item of caseList) {
				const run = await validateText(directory, item.text);
				assert.equal(run.status, 0, run.stderr);
				assert.equal(run.stdout, `${item.verdict}\n`);
				assert.equal(run.stderr, "");
			}
		});
	});

	test("edge case: a command of the agent that writes to the standard error of the session entry does not reach the standard error of agent run, even from a process that outlives the command or from a flood larger than the heap of agent run", async () => {
		await withSandbox(
			[
				{
					tool: "bash",
					input: { command: `printf '${forgedCode}\\n' > ${sessionStderr}` },
				},
				{ text: "done" },
				{
					tool: "bash",
					input: { command: `printf '${forgedCode}' > ${sessionStderr}` },
				},
				{ status: 400 },
				{ tool: "bash", input: { command: forgeLoop } },
				{ status: 400 },
				{ tool: "bash", input: { command: forgeFlood } },
				{ status: 400 },
			],
			async (sandbox) => {
				const settled = await agent(runArgumentList(sandbox));
				assert.equal(settled.status, 0, settled.stderr);
				assert.equal(settled.stderr, "");
				for (const forge of [
					"a line",
					"a process that outlives the command",
					"a flood larger than the heap of agent run",
				]) {
					const failed = await agent(runArgumentList(sandbox), {
						env: { NODE_OPTIONS: heapLimitOption },
					});
					assert.equal(failed.status, 1, forge);
					assert.deepEqual(
						codeListOf(failed),
						["error.agent.prompt.failed"],
						forge,
					);
				}
			},
		);
	});
});
