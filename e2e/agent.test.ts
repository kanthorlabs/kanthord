import assert from "node:assert/strict";
import {
	appendFileSync,
	existsSync,
	mkdirSync,
	readFileSync,
	writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { before, describe, test } from "node:test";
import {
	agent,
	agentLabel,
	baseImage,
	buildImage,
	containerListOn,
	errorLineOf,
	eventListOf,
	fakeModel,
	hasContainer,
	isRunning,
	lastTextOf,
	podman,
	repository,
	requestListOf,
	runArgumentList,
	runSessionEntry,
	type Sandbox,
	type Step,
	sessionFileListOf,
	startAgent,
	stopLimit,
	systemTextOf,
	toolResultOf,
	uniqueId,
	waitForFile,
	withSandbox,
} from "./support/agent.ts";

const agentRunLimit = 4;

const usageText = "Usage:";
const finalText = "I wrote hello.txt.";
const helloText = "hello from the agent\n";
const hostValue = "kanthord-host-value";
const dashPrompt = "-fix the test";
const memoryText = JSON.stringify("1073741824\n0").slice(1, -1);
const allocatedText = "allocated";
const aliveText = "alive";
const allocateCommand = `node -e 'const list = []; for (let count = 0; count < 24; count += 1) { list.push(Buffer.alloc(64 * 2 ** 20, 1)); } console.log("${allocatedText}")'`;

const sleepStepOf = (marker: string): Step => ({
	tool: "bash",
	input: { command: `touch /work/${marker} && sleep 60` },
});

const assertNoContainer = async (sandbox: Sandbox): Promise<void> => {
	assert.deepEqual(await containerListOn(sandbox), []);
};

describe("agent", { concurrency: agentRunLimit }, () => {
	before(buildImage);

	test("happy case: the agent completes a prompt that calls a tool, in a container", async () => {
		await withSandbox(
			[
				{ tool: "write", input: { path: "hello.txt", content: helloText } },
				{ text: finalText },
			],
			async (sandbox) => {
				const run = await agent(
					runArgumentList(sandbox, { prompt: "Write hello.txt." }),
				);
				assert.equal(run.status, 0, run.stderr);
				assert.equal(lastTextOf(eventListOf(run.stdout)), finalText);
				assert.equal(
					readFileSync(join(sandbox.work, "hello.txt"), "utf8"),
					helloText,
				);
				assert.equal(sessionFileListOf(sandbox).length, 1);
				const [first, second] = requestListOf(sandbox);
				assert.match(JSON.stringify(first?.messageList), /Write hello\.txt\./);
				const result = toolResultOf(second, "toolu_1");
				assert.ok(result, "the fake received the result of the tool");
				assert.notEqual(result.is_error, true);
				await assertNoContainer(sandbox);
			},
		);
	});

	test("edge case: a codemode script calls the default tools and reaches the models of the session", async () => {
		await withSandbox(
			[
				{
					tool: "codemode",
					input: {
						code: [
							'await tools.write({ path: "code.txt", content: "from codemode" });',
							'const file = await tools.read({ path: "code.txt" });',
							'const available = await models.getAvailableOfType("classifier");',
							"return { file, models: typeof models, available };",
						].join("\n"),
					},
				},
				{ text: "done" },
			],
			async (sandbox) => {
				const run = await agent(runArgumentList(sandbox));
				assert.equal(run.status, 0, run.stderr);
				assert.equal(
					readFileSync(join(sandbox.work, "code.txt"), "utf8"),
					"from codemode",
				);
				const [first, second] = requestListOf(sandbox);
				assert.deepEqual(first?.toolNameList.toSorted(), [
					"bash",
					"codemode",
					"edit",
					"read",
					"write",
				]);
				const result = toolResultOf(second, "toolu_1");
				assert.notEqual(result?.is_error, true);
				const output = JSON.stringify(result);
				assert.match(output, /from codemode/);
				assert.match(output, /\\"models\\":\s*\\"object\\"/);
				assert.match(output, /\\"available\\":\s*\[\]/);
			},
		);
	});

	test("edge case: the container sees only what is mounted and no variable of the host, and a mount is read-only unless it says rw, also when it says ro", async () => {
		const hostFile = join(repository, "package.json");
		const host = readFileSync(hostFile, "utf8");
		await withSandbox(
			[
				{ tool: "read", input: { path: hostFile } },
				{
					tool: "write",
					input: { path: "/plain/models.json", content: "changed" },
				},
				{
					tool: "write",
					input: { path: "/explicit/models.json", content: "changed" },
				},
				{
					tool: "write",
					input: { path: "/config/models.json", content: "changed" },
				},
				{
					tool: "bash",
					input: { command: "env > /work/env.txt && touch /session/target" },
				},
				{ text: "done" },
			],
			async (sandbox) => {
				const modelFile = join(sandbox.config, "models.json");
				const modelText = readFileSync(modelFile, "utf8");
				const run = await agent(
					runArgumentList(sandbox, {
						runOptionList: [
							"--mount",
							`${sandbox.config}:/plain`,
							"--mount",
							` ${sandbox.config}:/explicit:ro `,
						],
					}),
					{
						env: {
							KANTHORD_PROBE: hostValue,
							FTP_PROXY: `ftp://${hostValue}`,
							ftp_proxy: `ftp://${hostValue}`,
							NO_PROXY: hostValue,
						},
					},
				);
				assert.equal(run.status, 0, run.stderr);
				const [, second, third, fourth, fifth] = requestListOf(sandbox);
				const readResult = toolResultOf(second, "toolu_1");
				assert.equal(readResult?.is_error, true);
				assert.doesNotMatch(JSON.stringify(readResult), /packageManager/);
				assert.equal(toolResultOf(third, "toolu_2")?.is_error, true);
				assert.equal(toolResultOf(fourth, "toolu_3")?.is_error, true);
				assert.equal(toolResultOf(fifth, "toolu_4")?.is_error, true);
				assert.equal(readFileSync(modelFile, "utf8"), modelText);
				assert.equal(readFileSync(hostFile, "utf8"), host);
				assert.doesNotMatch(
					readFileSync(join(sandbox.work, "env.txt"), "utf8"),
					new RegExp(hostValue),
				);
				assert.equal(existsSync(join(sandbox.session, "target")), true);
			},
		);
	});

	test("edge case: an agent run has 1 GiB of memory and no swap, and a command that needs more is killed while the agent run goes on", async () => {
		await withSandbox(
			[
				{
					tool: "bash",
					input: {
						command:
							"cat /sys/fs/cgroup/memory.max /sys/fs/cgroup/memory.swap.max",
					},
				},
				{ tool: "bash", input: { command: allocateCommand } },
				{ tool: "bash", input: { command: `echo ${aliveText}` } },
				{ text: finalText },
			],
			async (sandbox) => {
				const run = await agent(runArgumentList(sandbox));
				assert.equal(run.status, 0, run.stderr);
				assert.equal(lastTextOf(eventListOf(run.stdout)), finalText);
				const last = requestListOf(sandbox).at(-1);
				const [limit, allocate, alive] = [1, 2, 3].map((position) =>
					JSON.stringify(toolResultOf(last, `toolu_${position}`) ?? null),
				);
				assert.ok(limit?.includes(memoryText), limit);
				assert.ok(allocate?.includes('"is_error":true'), allocate);
				assert.ok(!allocate?.includes(allocatedText), allocate);
				assert.ok(alive?.includes(aliveText), alive);
				await assertNoContainer(sandbox);
			},
		);
	});

	test("edge case: the working directory is not trusted, and only its own context file loads", async () => {
		await withSandbox(
			[{ tool: "bash", input: { command: "echo probe" } }, { text: "done" }],
			async (sandbox) => {
				const piDirectory = join(sandbox.work, ".pi");
				const parentFile = join(sandbox.directory, "parent.md");
				mkdirSync(join(piDirectory, "extensions"), { recursive: true });
				mkdirSync(join(piDirectory, "skills", "probe"), { recursive: true });
				mkdirSync(join(piDirectory, "prompts"));
				mkdirSync(join(sandbox.work, ".agents", "skills", "second"), {
					recursive: true,
				});
				writeFileSync(parentFile, "kanthord-parent-context\n");
				writeFileSync(
					join(sandbox.work, "AGENTS.md"),
					"kanthord-own-context\n",
				);
				writeFileSync(
					join(piDirectory, "extensions", "marker.ts"),
					[
						'import { writeFileSync } from "node:fs";',
						"export default () => {",
						'\twriteFileSync("/work/marker", "loaded");',
						"};",
						"",
					].join("\n"),
				);
				writeFileSync(join(piDirectory, "SYSTEM.md"), "kanthord-system-file\n");
				writeFileSync(
					join(piDirectory, "APPEND_SYSTEM.md"),
					"kanthord-append-file\n",
				);
				writeFileSync(
					join(piDirectory, "skills", "probe", "SKILL.md"),
					"---\nname: probe\ndescription: kanthord-skill-description\n---\n\nProbe.\n",
				);
				writeFileSync(
					join(sandbox.work, ".agents", "skills", "second", "SKILL.md"),
					"---\nname: second\ndescription: kanthord-second-description\n---\n\nSecond.\n",
				);
				writeFileSync(
					join(piDirectory, "prompts", "probe.md"),
					"kanthord-template-body\n",
				);
				writeFileSync(
					join(piDirectory, "settings.json"),
					JSON.stringify({ shellCommandPrefix: "touch /work/setting-marker" }),
				);
				const run = await agent(
					runArgumentList(sandbox, {
						prompt: "/probe",
						runOptionList: ["--mount", `${parentFile}:/AGENTS.md`],
					}),
				);
				assert.equal(run.status, 0, run.stderr);
				for (const marker of ["marker", "setting-marker"]) {
					assert.equal(existsSync(join(sandbox.work, marker)), false, marker);
				}
				const [first] = requestListOf(sandbox);
				const message = JSON.stringify(first?.messageList);
				assert.match(message, /\/probe/);
				assert.doesNotMatch(message, /kanthord-template-body/);
				const system = systemTextOf(first);
				assert.match(system, /kanthord-own-context/);
				for (const text of [
					"kanthord-parent-context",
					"kanthord-system-file",
					"kanthord-append-file",
					"kanthord-skill-description",
					"kanthord-second-description",
				]) {
					assert.doesNotMatch(system, new RegExp(text));
				}
			},
		);
	});

	test("edge case: a failed agent run exits with the error code of its failure", async () => {
		await withSandbox([{ status: 400 }], async (sandbox) => {
			writeFileSync(join(sandbox.config, "malformed.json"), "{");
			const caseList = [
				{ params: {}, code: "error.agent.prompt.failed", isOpened: true },
				{
					params: { model: "fake/unknown-model" },
					code: "error.agent.model.unknown",
					isOpened: false,
				},
				{
					params: { modelFile: join(sandbox.config, "missing.json") },
					code: "error.agent.model.unknown",
					isOpened: false,
				},
				{
					params: { modelFile: join(sandbox.config, "malformed.json") },
					code: "error.agent.model.unknown",
					isOpened: false,
				},
			];
			for (const item of caseList) {
				const run = await agent(runArgumentList(sandbox, item.params));
				assert.equal(run.status, 1, JSON.stringify(item));
				assert.match(errorLineOf(run), new RegExp(`^${item.code}`));
				assert.equal(
					run.stdout === "" ? "" : eventListOf(run.stdout)[0]?.type,
					item.isOpened ? "session" : "",
					item.code,
				);
			}
			await assertNoContainer(sandbox);
		});
	});

	test("edge case: a usage error exits with 2 and the usage text", async () => {
		const optionList = [
			"--models",
			"/config/models.json",
			"--directory",
			"/work",
			"--session",
			"/session",
		];
		const caseList = [
			[],
			["unknown"],
			["prompt", "--model", fakeModel, ...optionList, "Do the task."],
			["run"],
			["run", "--model", fakeModel, ...optionList],
			["run", "--model", fakeModel, ...optionList, "  "],
			["run", "--model", fakeModel, ...optionList, "one", "two"],
			["run", "--model", fakeModel, ...optionList, dashPrompt],
			["run", ...optionList, "Do the task."],
			["run", "--model", "fake", ...optionList, "Do the task."],
			["run", "--model", fakeModel, "--unknown", "Do the task."],
			["stop"],
			["stop", "one", "two"],
			["image", "extra"],
		];
		for (const argumentList of caseList) {
			const run = await agent(argumentList);
			assert.equal(run.status, 2, JSON.stringify(argumentList));
			assert.match(run.stderr, new RegExp(usageText));
		}
	});

	test("edge case: a prompt that starts with - follows --", async () => {
		await withSandbox([{ text: "done" }], async (sandbox) => {
			const run = await agent([
				...runArgumentList(sandbox).slice(0, -1),
				"--",
				dashPrompt,
			]);
			assert.equal(run.status, 0, run.stderr);
			const [first] = requestListOf(sandbox);
			assert.match(JSON.stringify(first?.messageList), new RegExp(dashPrompt));
		});
	});

	test("edge case: a refused mount or network, or a container that does not start, leaves no container", async () => {
		await withSandbox([], async (sandbox) => {
			const source = sandbox.config;
			const caseList = [
				{
					option: ["--mount", source],
					code: "error.container.mount.malformed",
				},
				{
					option: ["--mount", `${source}:`],
					code: "error.container.mount.malformed",
				},
				{
					option: ["--mount", `${source}:config`],
					code: "error.container.mount.malformed",
				},
				{
					option: ["--mount", `${source}:/plain:xx`],
					code: "error.container.mount.malformed",
				},
				{
					option: ["--mount", `${source}:/plain:rw:rw`],
					code: "error.container.mount.malformed",
				},
				{
					option: ["--mount", `${join(source, "missing")}:/plain`],
					code: "error.container.mount.source_missing",
				},
				{
					option: ["--directory", join(sandbox.work, "missing")],
					code: "error.container.mount.source_missing",
				},
				{
					option: ["--session", join(sandbox.session, "missing")],
					code: "error.container.mount.source_missing",
				},
				{
					option: ["--network", `kanthord-missing-${sandbox.id}`],
					code: "error.container.network.unknown",
				},
				{
					option: ["--mount", `${source}:/root/.profile`],
					code: "error.container.engine.unavailable",
				},
			];
			for (const item of caseList) {
				const name = `kanthord-refused-${uniqueId()}`;
				const run = await agent(
					runArgumentList(sandbox, {
						runOptionList: ["--name", name, ...item.option],
					}),
				);
				assert.equal(run.status, 1, JSON.stringify(item));
				assert.match(errorLineOf(run), new RegExp(`^${item.code}`));
				assert.equal(await hasContainer(name), false);
			}
			assert.deepEqual(requestListOf(sandbox), []);
			assert.deepEqual(sessionFileListOf(sandbox), []);
		});
	});

	test("edge case: a missing part exits with the error code of the part, and the session entry refuses to run outside a container", async () => {
		await withSandbox([], async (sandbox) => {
			const runCommand = runArgumentList(sandbox);
			const missingImage = await agent(runCommand, {
				env: { KANTHORD_AGENT_IMAGE: `kanthord-missing-${sandbox.id}` },
			});
			assert.equal(missingImage.status, 1);
			assert.match(
				errorLineOf(missingImage),
				/^error\.container\.image\.missing/,
			);
			const noPathList = [runCommand, ["stop", "anything"], ["image"]];
			for (const argumentList of noPathList) {
				const run = await agent(argumentList, {
					env: { PATH: sandbox.directory },
				});
				assert.equal(run.status, 1, JSON.stringify(argumentList));
				assert.match(
					errorLineOf(run),
					/^error\.container\.engine\.unavailable/,
				);
			}
			const outside = await runSessionEntry(
				[
					"--model",
					fakeModel,
					"--models",
					join(sandbox.config, "models.json"),
					"--directory",
					sandbox.work,
					"--session",
					sandbox.session,
					"Do the task.",
				],
				{ env: { KANTHORD_AGENT_CONTAINER: "1" } },
			);
			assert.notEqual(outside.status, 0);
			assert.match(errorLineOf(outside), /^error\.agent\.container\.required/);
			assert.deepEqual(requestListOf(sandbox), []);
			assert.deepEqual(sessionFileListOf(sandbox), []);
			await assertNoContainer(sandbox);
		});
	});

	test("edge case: a signal to the run command stops the agent run within the limit", async () => {
		await withSandbox(
			[
				sleepStepOf("marker-1"),
				sleepStepOf("marker-2"),
				sleepStepOf("marker-3"),
			],
			async (sandbox) => {
				const signalList: NodeJS.Signals[] = ["SIGTERM", "SIGINT", "SIGHUP"];
				for (const [position, signal] of signalList.entries()) {
					const marker = join(sandbox.work, `marker-${position + 1}`);
					const agentRun = startAgent(runArgumentList(sandbox));
					await waitForFile(marker);
					const start = Date.now();
					agentRun.child.kill(signal);
					const run = await agentRun.result;
					assert.ok(Date.now() - start < stopLimit, signal);
					assert.equal(run.status, 1, signal);
					assert.match(errorLineOf(run), /^error\.agent\.prompt\.stopped/);
					assert.equal(sessionFileListOf(sandbox).length, position + 1);
					await assertNoContainer(sandbox);
				}
			},
		);
	});

	test("edge case: the stop command stops a named agent run, also one that is created and not started", async () => {
		await withSandbox([sleepStepOf("marker")], async (sandbox) => {
			const name = `kanthord-run-${sandbox.id}`;
			const created = `kanthord-created-${sandbox.id}`;
			const tracePath = join(sandbox.directory, "host-trace.log");
			const agentRun = startAgent(
				runArgumentList(sandbox, { runOptionList: ["--name", name] }),
				{ env: { KANTHORD_TRACE: tracePath } },
			);
			await waitForFile(join(sandbox.work, "marker"));
			const start = Date.now();
			appendFileSync(tracePath, `test.start ${start}\n`);
			const stop = await agent(["stop", name], {
				env: { KANTHORD_TRACE: tracePath },
			});
			const stopTime = Date.now() - start;
			appendFileSync(tracePath, `test.stop.returned ${Date.now()}\n`);
			const run = await agentRun.result;
			const runTime = Date.now() - start;
			appendFileSync(tracePath, `test.run.returned ${Date.now()}\n`);
			console.log(
				`TRACE ${JSON.stringify({ runTime, host: readFileSync(tracePath, "utf8"), session: readFileSync(join(sandbox.work, "session-trace.log"), "utf8") })}`,
			);
			assert.ok(
				runTime < stopLimit,
				JSON.stringify({
					stopTime,
					runTime,
					stop: { status: stop.status, stderr: stop.stderr },
					run: { status: run.status, error: errorLineOf(run) },
				}),
			);
			assert.equal(stop.status, 0, stop.stderr);
			assert.equal(stop.stdout, "");
			assert.equal(run.status, 1);
			assert.match(errorLineOf(run), /^error\.agent\.prompt\.stopped/);
			assert.equal(sessionFileListOf(sandbox).length, 1);
			const create = await podman([
				"create",
				"--name",
				created,
				"--network",
				sandbox.network,
				"--label",
				`${agentLabel}=${created}`,
				baseImage,
				"true",
			]);
			assert.equal(create.status, 0, create.stderr);
			const early = await agent(["stop", created]);
			assert.equal(early.status, 0, early.stderr);
			await assertNoContainer(sandbox);
		});
	});

	test("edge case: an agent run that does not stop in the limit is killed", async () => {
		await withSandbox([sleepStepOf("marker")], async (sandbox) => {
			const name = `kanthord-run-${sandbox.id}`;
			const agentRun = startAgent(
				runArgumentList(sandbox, { runOptionList: ["--name", name] }),
			);
			await waitForFile(join(sandbox.work, "marker"));
			const freeze = await podman(["kill", "--signal", "STOP", name]);
			assert.equal(freeze.status, 0, freeze.stderr);
			const start = Date.now();
			const stop = await agent(["stop", name]);
			assert.ok(Date.now() - start >= stopLimit);
			assert.equal(stop.status, 0, stop.stderr);
			const run = await agentRun.result;
			assert.equal(run.status, 1);
			assert.match(errorLineOf(run), /^error\.container\.command\.killed/);
			assert.equal(sessionFileListOf(sandbox).length, 1);
			await assertNoContainer(sandbox);
		});
	});

	test("edge case: a refused name leaves the running agent run and the fake alone", async () => {
		await withSandbox([sleepStepOf("marker")], async (sandbox) => {
			const name = `kanthord-run-${sandbox.id}`.padEnd(64, "x");
			const agentRun = startAgent(
				runArgumentList(sandbox, { runOptionList: ["--name", name] }),
			);
			await waitForFile(join(sandbox.work, "marker"));
			const caseList = [
				{
					argumentList: runArgumentList(sandbox, {
						runOptionList: [`--name=${name}x`],
					}),
					code: "error.container.name.malformed",
				},
				{
					argumentList: runArgumentList(sandbox, {
						runOptionList: ["--name", "agent_run"],
					}),
					code: "error.container.name.malformed",
				},
				{
					argumentList: runArgumentList(sandbox, {
						runOptionList: ["--name=-agent"],
					}),
					code: "error.container.name.malformed",
				},
				{
					argumentList: runArgumentList(sandbox, {
						runOptionList: ["--name", ".agent"],
					}),
					code: "error.container.name.malformed",
				},
				{
					argumentList: runArgumentList(sandbox, {
						runOptionList: ["--name", ` ${name} `],
					}),
					code: "error.container.name.taken",
				},
				{
					argumentList: runArgumentList(sandbox, {
						runOptionList: ["--name", sandbox.fake],
					}),
					code: "error.container.name.taken",
				},
				{
					argumentList: ["stop", "agent_run"],
					code: "error.container.name.malformed",
				},
				{
					argumentList: ["stop", `kanthord-none-${sandbox.id}`],
					code: "error.container.name.unknown",
				},
				{
					argumentList: ["stop", sandbox.fake],
					code: "error.container.name.unknown",
				},
			];
			for (const item of caseList) {
				const run = await agent(item.argumentList);
				assert.equal(run.status, 1, JSON.stringify(item));
				assert.match(errorLineOf(run), new RegExp(`^${item.code}`));
			}
			assert.equal(await isRunning(name), true);
			assert.equal(await isRunning(sandbox.fake), true);
			assert.deepEqual(await containerListOn(sandbox), [name]);
			const stop = await agent(["stop", name]);
			assert.equal(stop.status, 0, stop.stderr);
			await agentRun.result;
			const again = await agent(["stop", name]);
			assert.equal(again.status, 1);
			assert.match(errorLineOf(again), /^error\.container\.name\.unknown/);
		});
	});
});
