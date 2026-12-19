import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { before, describe, test } from "node:test";
import {
	agent,
	agentLabel,
	buildImage,
	endOf,
	podman,
	repository,
	runSessionEntry,
	startAgent,
	stopLimit,
	uniqueId,
	waitForFile,
} from "./support/agent.ts";
import {
	baseImage,
	containerListOn,
	fakeModel,
	hasContainer,
	holdStepOf,
	isRunning,
	keepFailedSandbox,
	runArgumentList,
	type Sandbox,
	type Step,
	sandboxOf,
	sessionFileListOf,
	signalSessionEntry,
} from "./support/sandbox.ts";
import {
	errorLineOf,
	eventListOf,
	lastTextOf,
	requestListOf,
	systemTextOf,
	toolResultOf,
} from "./support/transcript.ts";

const agentRunLimit = 4;

const usageText = "Usage:";
const finalText = "I wrote hello.txt.";
const helloText = "hello from the agent\n";
const hostValue = "kanthord-host-value";
const probeText = "kanthord-probe\n";
const dashPrompt = "-fix the test";
const memoryText = JSON.stringify("1073741824\n0").slice(1, -1);
const allocatedText = "allocated";
const aliveText = "alive";
const allocateCommand = `node -e 'const list = []; for (let count = 0; count < 24; count += 1) { list.push(Buffer.alloc(64 * 2 ** 20, 1)); } console.log("${allocatedText}")'`;

const freeModel = "vercel-ai-gateway/nvidia/nemotron-3.5-lightning-free:off";
const freeKeyVariable = "AI_GATEWAY_API_KEY";

interface Thinking {
	type?: string;
}

interface OutputConfig {
	effort?: string;
}

interface RequestBody {
	model?: string;
	thinking?: Thinking;
	output_config?: OutputConfig;
}

const bodyListOf = (sandbox: Sandbox): RequestBody[] =>
	readFileSync(sandbox.log, "utf8")
		.split("\n")
		.filter((line) => line !== "")
		.map((line): RequestBody => JSON.parse(line));

const mountMalformedCode = "error.container.mount.malformed";
const mountMalformedLine = `${mountMalformedCode} {"option":"mount"}`;
const floodStepCount = 4;
const floodStep: Step = {
	tool: "bash",
	input: { command: "head -c 40000 /dev/zero | tr '\\0' a" },
};

const assertNoContainer = async (sandbox: Sandbox): Promise<void> => {
	assert.deepEqual(await containerListOn(sandbox), []);
};

describe("agent", { concurrency: agentRunLimit }, () => {
	before(buildImage);
	keepFailedSandbox();

	test("happy case: the agent completes a prompt that calls a tool, in a container", async () => {
		await using sandbox = await sandboxOf([
			{ tool: "write", input: { path: "hello.txt", content: helloText } },
			{ text: finalText },
		]);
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
	});

	test("edge case: a codemode script calls the default tools and reaches the models of the session", async () => {
		await using sandbox = await sandboxOf([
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
		]);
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
		assert.match(output, /\\"available\\":\s*\[/);
	});

	test("edge case: the container sees only what is mounted and no variable of the host, and a mount is read-only unless it says rw, also when it says ro", async () => {
		const hostFile = join(repository, "package.json");
		const host = readFileSync(hostFile, "utf8");
		await using sandbox = await sandboxOf([
			{ tool: "read", input: { path: hostFile } },
			{
				tool: "write",
				input: { path: "/plain/probe.txt", content: "changed" },
			},
			{
				tool: "write",
				input: { path: "/explicit/probe.txt", content: "changed" },
			},
			{
				tool: "bash",
				input: { command: "env > /work/env.txt && touch /session/target" },
			},
			{ text: "done" },
		]);
		const probeFile = join(sandbox.config, "probe.txt");
		writeFileSync(probeFile, probeText);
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
		const [, second, third, fourth] = requestListOf(sandbox);
		const readResult = toolResultOf(second, "toolu_1");
		assert.equal(readResult?.is_error, true);
		assert.doesNotMatch(JSON.stringify(readResult), /packageManager/);
		assert.equal(toolResultOf(third, "toolu_2")?.is_error, true);
		assert.equal(toolResultOf(fourth, "toolu_3")?.is_error, true);
		assert.equal(readFileSync(probeFile, "utf8"), probeText);
		assert.equal(readFileSync(hostFile, "utf8"), host);
		assert.doesNotMatch(
			readFileSync(join(sandbox.work, "env.txt"), "utf8"),
			new RegExp(hostValue),
		);
		assert.equal(existsSync(join(sandbox.session, "target")), true);
	});

	test("edge case: a Node process in the container has the compile cache that the image holds, so the session entry does not compile its sources again at every start", async () => {
		await using sandbox = await sandboxOf([
			{
				tool: "bash",
				input: {
					command:
						'node --eval \'const directory = require("node:module").getCompileCacheDir(); console.log(directory, require("node:fs").readdirSync(directory).length);\' > /work/cache.txt',
				},
			},
			{ text: "done" },
		]);
		const run = await agent(runArgumentList(sandbox));
		assert.equal(run.status, 0, run.stderr);
		const [directory = "", count = ""] = readFileSync(
			join(sandbox.work, "cache.txt"),
			"utf8",
		)
			.trim()
			.split(" ");
		assert.ok(directory.startsWith("/kanthord/.compile-cache/"), directory);
		assert.ok(Number(count) > 0, count);
	});

	test("edge case: git in the container makes an object file by a rename and not by a link, so that a commit on a directory of the host reads back the object that it wrote (#157)", async () => {
		await using sandbox = await sandboxOf([
			{
				tool: "bash",
				input: {
					command:
						"git init --quiet /work/made && git -C /work/made config --get core.createObject && git -C /work/made -c user.name=kanthord -c user.email=kanthord@example.invalid commit --quiet --allow-empty --message first && git -C /work/made cat-file -t HEAD",
				},
			},
			{ text: finalText },
		]);
		const run = await agent(runArgumentList(sandbox));
		assert.equal(run.status, 0, run.stderr);
		const result = JSON.stringify(
			toolResultOf(requestListOf(sandbox).at(-1), "toolu_1") ?? null,
		);
		assert.ok(result.includes("rename\\ncommit\\n"), result);
	});

	test("edge case: an agent run has 1 GiB of memory and no swap, and a command that needs more is killed while the agent run goes on", async () => {
		await using sandbox = await sandboxOf([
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
		]);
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
	});

	test("edge case: --memory-limit-megabyte and --cpu-limit set the memory and the CPUs of the container, with no swap", async () => {
		await using sandbox = await sandboxOf([
			{
				tool: "bash",
				input: {
					command:
						"cat /sys/fs/cgroup/memory.max /sys/fs/cgroup/memory.swap.max /sys/fs/cgroup/cpu.max",
				},
			},
			{ text: finalText },
		]);
		const run = await agent(
			runArgumentList(sandbox, {
				runOptionList: [
					"--memory-limit-megabyte",
					"1536",
					"--cpu-limit",
					"1.5",
				],
			}),
		);
		assert.equal(run.status, 0, run.stderr);
		const limit = JSON.stringify(
			toolResultOf(requestListOf(sandbox).at(-1), "toolu_1") ?? null,
		);
		assert.ok(
			limit.includes(
				JSON.stringify("1610612736\n0\n150000 100000").slice(1, -1),
			),
			limit,
		);
		await assertNoContainer(sandbox);
	});

	test("edge case: the working directory is not trusted, and only its own context file loads", async () => {
		await using sandbox = await sandboxOf([
			{ tool: "bash", input: { command: "echo probe" } },
			{ text: "done" },
		]);
		const piDirectory = join(sandbox.work, ".pi");
		const parentFile = join(sandbox.directory, "parent.md");
		mkdirSync(join(piDirectory, "extensions"), { recursive: true });
		mkdirSync(join(piDirectory, "skills", "probe"), { recursive: true });
		mkdirSync(join(piDirectory, "prompts"));
		mkdirSync(join(sandbox.work, ".agents", "skills", "second"), {
			recursive: true,
		});
		writeFileSync(parentFile, "kanthord-parent-context\n");
		writeFileSync(join(sandbox.work, "AGENTS.md"), "kanthord-own-context\n");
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
	});

	test("edge case: a failed agent run exits with the error code of its failure", async () => {
		await using sandbox = await sandboxOf([{ status: 400 }]);
		const caseList = [
			{ params: {}, code: "error.agent.provider.failed", isOpened: true },
			{
				params: { model: "anthropic/kanthord-unknown-model:off" },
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

	test("edge case: the thinking level of --model reaches the model provider, the id of a model keeps each slash and each colon before its level, and a level that the model does not have is refused before any request", async () => {
		await using sandbox = await sandboxOf([
			{ text: "done" },
			{ text: "done" },
			{ text: "done" },
		]);
		for (const model of [
			"anthropic/claude-sonnet-4-6:high",
			"anthropic/claude-sonnet-4-6:off",
		]) {
			const run = await agent(runArgumentList(sandbox, { model }));
			assert.equal(run.status, 0, `${model}\n${run.stderr}`);
		}
		const free = await agent(
			runArgumentList(sandbox, {
				model: freeModel,
				variables: [freeKeyVariable],
			}),
			{ env: { [freeKeyVariable]: "kanthord-made-up-key" } },
		);
		assert.equal(free.status, 0, free.stderr);
		const [high, off, freeBody] = bodyListOf(sandbox);
		assert.equal(high?.thinking?.type, "adaptive");
		assert.equal(high?.output_config?.effort, "high");
		assert.equal(off?.thinking?.type, "disabled");
		assert.equal(freeBody?.model, "nvidia/nemotron-3.5-lightning-free");
		const refusedList = [
			{
				model: "anthropic/claude-sonnet-4-6:xhigh",
				line: 'error.agent.thinking.unsupported {"model":"anthropic/claude-sonnet-4-6:xhigh"}',
			},
			{
				model: "anthropic/claude-sonnet-4-6:batch:off",
				line: 'error.agent.model.unknown {"model":"anthropic/claude-sonnet-4-6:batch"',
			},
		];
		for (const item of refusedList) {
			const run = await agent(runArgumentList(sandbox, { model: item.model }));
			assert.equal(run.status, 1, run.stderr);
			assert.ok(errorLineOf(run).startsWith(item.line), errorLineOf(run));
		}
		assert.equal(bodyListOf(sandbox).length, 3);
		await assertNoContainer(sandbox);
	});

	test("edge case: a usage error exits with 2 and the usage text", async () => {
		const optionList = ["--directory", "/work", "--session", "/session"];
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
			...[
				"anthropic/claude-sonnet-4-6",
				"anthropic/claude-sonnet-4-6:fast",
				"anthropic/claude sonnet-4-6:off",
				"anthropic/claude-sonnet-4-6 :off",
				"anthropic/claude-sonnet-4-6\t:off",
				"anthropic/claude-sonnet-4-6:",
			].map((model) => [
				"run",
				"--model",
				model,
				...optionList,
				"Do the task.",
			]),
			["run", "--model", fakeModel, "--unknown", "Do the task."],
			[
				"run",
				"--model",
				fakeModel,
				"--models",
				"/config/models.json",
				...optionList,
				"Do the task.",
			],
			...["fake:8080", "ftp://fake:8080", "http://user:password@fake:8080"].map(
				(baseUrl) => [
					"run",
					"--model",
					fakeModel,
					"--base-url",
					baseUrl,
					...optionList,
					"Do the task.",
				],
			),
			...[
				["--memory-limit-megabyte", "5"],
				["--memory-limit-megabyte", "512.5"],
				["--memory-limit-megabyte", "many"],
				["--cpu-limit", "0"],
				["--cpu-limit", "-1"],
				["--cpu-limit", "two"],
			].map((limitList) => [
				"run",
				"--model",
				fakeModel,
				...limitList,
				...optionList,
				"Do the task.",
			]),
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
		await using sandbox = await sandboxOf([{ text: "done" }]);
		const run = await agent([
			...runArgumentList(sandbox).slice(0, -1),
			"--",
			dashPrompt,
		]);
		assert.equal(run.status, 0, run.stderr);
		const [first] = requestListOf(sandbox);
		assert.match(JSON.stringify(first?.messageList), new RegExp(dashPrompt));
	});

	test("edge case: a refused mount or network, or a container that does not start, leaves no container", async () => {
		await using sandbox = await sandboxOf([]);
		const source = sandbox.config;
		const caseList = [
			{
				option: ["--mount", source],
				code: mountMalformedCode,
			},
			{
				option: ["--mount", `${source}:`],
				code: mountMalformedCode,
			},
			{
				option: ["--mount", `${source}:config`],
				code: mountMalformedCode,
			},
			{
				option: ["--mount", `${source}:/plain:xx`],
				code: mountMalformedCode,
			},
			{
				option: ["--mount", `${source}:/plain:rw:rw`],
				code: mountMalformedCode,
			},
			{
				option: ["--mount", ":/plain"],
				code: mountMalformedCode,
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
				option: ["--network", "bad/name"],
				code: "error.container.network.unknown",
			},
			{
				option: ["--network=--privileged"],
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
			if (item.code === mountMalformedCode) {
				assert.equal(errorLineOf(run), mountMalformedLine);
			}
			assert.equal(await hasContainer(name), false);
		}
		assert.deepEqual(requestListOf(sandbox), []);
		assert.deepEqual(sessionFileListOf(sandbox), []);
	});

	test("edge case: a missing part exits with the error code of the part, and the session entry refuses to run outside a container", async () => {
		await using sandbox = await sandboxOf([]);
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
			assert.match(errorLineOf(run), /^error\.container\.engine\.unavailable/);
		}
		const outside = await runSessionEntry(
			[
				"--model",
				fakeModel,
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

	test("edge case: a signal to the run command stops the agent run within the limit", async () => {
		await using sandbox = await sandboxOf([
			holdStepOf("/work/marker-1"),
			holdStepOf("/work/marker-2"),
			holdStepOf("/work/marker-3"),
		]);
		const signalList: NodeJS.Signals[] = ["SIGTERM", "SIGINT", "SIGHUP"];
		for (const [position, signal] of signalList.entries()) {
			const marker = join(sandbox.work, `marker-${position + 1}`);
			const agentRun = startAgent(runArgumentList(sandbox));
			await waitForFile(marker, { source: agentRun });
			agentRun.child.kill(signal);
			const run = await agentRun.result;
			assert.equal(run.status, 1, `${signal} ${errorLineOf(run)}`);
			assert.match(errorLineOf(run), /^error\.agent\.prompt\.stopped/, signal);
			assert.equal(sessionFileListOf(sandbox).length, position + 1);
			await assertNoContainer(sandbox);
		}
	});

	test("edge case: the stop command stops a named agent run, also one that is created and not started", async () => {
		await using sandbox = await sandboxOf([holdStepOf("/work/marker")]);
		const name = `kanthord-run-${sandbox.id}`;
		const created = `kanthord-created-${sandbox.id}`;
		const agentRun = startAgent(
			runArgumentList(sandbox, { runOptionList: ["--name", name] }),
		);
		await waitForFile(join(sandbox.work, "marker"), { source: agentRun });
		const stop = await agent(["stop", name]);
		const run = await agentRun.result;
		assert.equal(stop.status, 0, stop.stderr);
		assert.equal(stop.stdout, "");
		assert.equal(run.status, 1, errorLineOf(run));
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

	test("edge case: an agent run that does not stop in the limit is killed", async () => {
		await using sandbox = await sandboxOf([holdStepOf("/work/marker")]);
		const name = `kanthord-run-${sandbox.id}`;
		const agentRun = startAgent(
			runArgumentList(sandbox, { runOptionList: ["--name", name] }),
		);
		await waitForFile(join(sandbox.work, "marker"), { source: agentRun });
		const freeze = await signalSessionEntry(name, "STOP");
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

	test("edge case: a refused name leaves the running agent run and the fake alone", async () => {
		await using sandbox = await sandboxOf([holdStepOf("/work/marker")]);
		const name = `kanthord-run-${sandbox.id}`.padEnd(64, "x");
		const agentRun = startAgent(
			runArgumentList(sandbox, { runOptionList: ["--name", name] }),
		);
		await waitForFile(join(sandbox.work, "marker"), { source: agentRun });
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

	test("edge case: an agent run whose standard output closes early still settles, and leaves no container", async () => {
		await using sandbox = await sandboxOf([
			...Array.from({ length: floodStepCount }, () => floodStep),
			{ text: "done" },
		]);
		const agentRun = startAgent(runArgumentList(sandbox));
		agentRun.child.stdout?.destroy();
		const run = await endOf(agentRun);
		assert.equal(run.status, 0, run.stderr);
		assert.equal(requestListOf(sandbox).length, floodStepCount + 1);
		await assertNoContainer(sandbox);
	});

	test("edge case: a command of the agent that kills the session entry ends the agent run as killed, and leaves no container", async () => {
		await using sandbox = await sandboxOf([
			{ tool: "bash", input: { command: "kill -KILL $PPID" } },
			{ text: "never" },
		]);
		const run = await agent(runArgumentList(sandbox));
		assert.equal(run.status, 1, run.stderr);
		assert.match(errorLineOf(run), /^error\.container\.command\.killed/);
		assert.equal(requestListOf(sandbox).length, 1);
		await assertNoContainer(sandbox);
	});

	test("edge case: two agent runs on one session directory leave two session files, and the second request holds nothing of the first", async () => {
		await using sandbox = await sandboxOf([
			{ text: "first answer" },
			{ text: "second answer" },
		]);
		for (const prompt of ["First prompt.", "Second prompt."]) {
			const run = await agent(runArgumentList(sandbox, { prompt }));
			assert.equal(run.status, 0, run.stderr);
		}
		assert.equal(sessionFileListOf(sandbox).length, 2);
		const second = JSON.stringify(requestListOf(sandbox)[1]?.messageList);
		assert.match(second, /Second prompt\./);
		assert.doesNotMatch(second, /First prompt|first answer/);
	});
});
