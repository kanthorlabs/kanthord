import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
	chmodSync,
	existsSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	symlinkSync,
	utimesSync,
	writeFileSync,
} from "node:fs";
import { delimiter, dirname, join, relative } from "node:path";
import { before, describe, test } from "node:test";
import {
	buildImage,
	type ContentBlock,
	completeLineListOf,
	containerListOn,
	endOf,
	keepFailedSandbox,
	partListOf,
	type Request,
	type Run,
	requestListOf,
	runClient,
	runContract,
	type Sandbox,
	type Step,
	sandboxOf,
	sessionEntryPath,
	startClient,
	Wait,
} from "./support/agent.ts";
import { recordListOf } from "./support/client.ts";
import {
	githubToken,
	keyBodyLine,
	privateKeyHead,
	privateKeyTail,
	stripeValue,
} from "./support/secret-case.ts";

interface FakePodman {
	seen: string;
	env: Record<string, string>;
}

interface TaskDraft {
	id: string;
	binding: string;
	verification: string[];
}

interface ClientSetup {
	root: string;
	client: string;
	config: string;
	remote: string;
}

interface ConfigParams {
	network?: string;
	override?: Record<string, unknown>;
}

interface ConfigCase {
	override: Record<string, unknown>;
	text?: string;
	file: string;
	line: string;
}

interface TimingCase {
	timing: unknown;
	path: string[];
}

interface OutputText {
	summary: string;
	remaining: string;
	blocker: string;
}

const clientRunLimit = 1;
const firstTaskId = "task_01M97XEYRA9D1B7D0JV2Y94541";
const secondTaskId = "task_01M97XEYRA9D1B7D0JV2Y94542";
const thirdTaskId = "task_01M97XEYRA9D1B7D0JV2Y94543";
const fourthTaskId = "task_01M97XEYRA9D1B7D0JV2Y94544";
const fifthTaskId = "task_01M97XEYRA9D1B7D0JV2Y94545";
const requirement = "Write the file hello.txt at the top of the repository.";
const criterion = "The file exists and the agent ran in the container.";
const helloCommand = "test -f hello.txt";
const markerCommand = "test -f /tmp/agent-marker";
const outputPath = "/output/output.md";
const workerIdLine = /^worker_id: worker_[0-9A-HJKMNP-TV-Z]{26}$/m;
const keyVariable = "ANTHROPIC_API_KEY";
const gitIdentity = { name: "KanthorD", email: "kanthord@example.com" };
const commitCommand = "git add -A && git commit --quiet --message work";
const outputSendBack =
	"The output file /output/output.md does not follow its form.";
const stateSendBack =
	"The working directory /work holds changes that are not committed.";
const lineSeparator = "\u2028";
const timingCaseList: TimingCase[] = [
	{ timing: [], path: [] },
	{ timing: { extra: 1 }, path: ["extra"] },
	{ timing: { heartbeat_period_second: 0 }, path: ["heartbeat_period_second"] },
	{
		timing: { heartbeat_period_second: 21 },
		path: ["heartbeat_period_second"],
	},
	{ timing: { acquire_period_second: 1.5 }, path: ["acquire_period_second"] },
	{ timing: { acquire_period_second: 3601 }, path: ["acquire_period_second"] },
	{ timing: { lock_renew_second: "10" }, path: ["lock_renew_second"] },
	{ timing: { lock_window_second: 3601 }, path: ["lock_window_second"] },
	{ timing: { lock_window_second: 29 }, path: ["lock_renew_second"] },
	{
		timing: { lock_renew_second: 2, lock_window_second: 5 },
		path: ["lock_renew_second"],
	},
	{ timing: { stop_limit_second: -1 }, path: ["stop_limit_second"] },
	{ timing: { stop_limit_second: 3601 }, path: ["stop_limit_second"] },
];
const keyMark = "redacted.secret.private_key";
const keyBodyList = ["first", "second"].map((word) =>
	Buffer.from(`the ${word} body line of a key `.repeat(3))
		.toString("base64")
		.slice(0, 64),
);
const keyText = [
	"The key follows.",
	privateKeyHead,
	...keyBodyList,
	privateKeyTail,
	"",
].join("\n");
const gitOptionList = [
	"-c",
	"user.name=kanthord",
	"-c",
	"user.email=kanthord@example.invalid",
	"-c",
	"init.defaultBranch=main",
];

const outputOf = (text: OutputText): string =>
	[
		"---",
		"version: 1",
		"---",
		"",
		"## Summary",
		"",
		text.summary,
		"",
		"## Decision",
		"",
		"- two-way: The file is at the top of the repository.",
		"",
		"## Remaining",
		"",
		...(text.remaining === "" ? [] : [text.remaining, ""]),
		"## Blocker",
		"",
		...(text.blocker === "" ? [] : [text.blocker, ""]),
		"## Suggestion",
		"",
	].join("\n");

const finishedOutput = outputOf({
	summary: "Wrote hello.txt.",
	remaining: "",
	blocker: "",
});

const brokenOutput = [
	"---",
	"version: 1",
	"---",
	"",
	"## Summary",
	"",
	"## Claim",
	"",
	"The file is written.",
	"",
].join("\n");

const commitStep: Step = { tool: "bash", input: { command: commitCommand } };

const helloStep: Step = {
	tool: "write",
	input: { path: "/work/hello.txt", content: "hello\n" },
};

const outputStepOf = (content: string): Step => ({
	tool: "write",
	input: { path: outputPath, content },
});

const bashStepOf = (command: string): Step => ({
	tool: "bash",
	input: { command },
});

const doneStep: Step = { text: "done" };

const orphanStepOf = (branch: string): Step =>
	bashStepOf(
		`git checkout --quiet --orphan ${branch} && git commit --quiet --all --message x`,
	);

const workStepList: Step[] = [
	helloStep,
	commitStep,
	{ tool: "bash", input: { command: "touch /tmp/agent-marker" } },
	{ tool: "write", input: { path: outputPath, content: finishedOutput } },
	{ text: "done" },
];

const git = (argumentList: string[]): string =>
	execFileSync("git", [...gitOptionList, ...argumentList], {
		encoding: "utf8",
		env: {
			PATH: process.env.PATH,
			GIT_CONFIG_NOSYSTEM: "1",
			GIT_CONFIG_GLOBAL: "/dev/null",
		},
	});

const makeRemote = (directory: string): string => {
	const seed = join(directory, "seed");
	const remote = join(directory, "remote.git");
	git(["init", "--quiet", seed]);
	writeFileSync(join(seed, "README.md"), "# Example\n");
	git(["-C", seed, "add", "README.md"]);
	git(["-C", seed, "commit", "--quiet", "--message", "first"]);
	git(["clone", "--quiet", "--bare", seed, remote]);
	return remote;
};

const taskRecordOf = (draft: TaskDraft): string =>
	[
		"---",
		"version: 1",
		`id: ${draft.id}`,
		`name: Task ${draft.id.slice(-2)}`,
		"label:",
		"  worker: coder",
		"bindings:",
		`  repository: '${draft.binding}'`,
		...(draft.verification.length === 0
			? ["verification: []"]
			: [
					"verification:",
					...draft.verification.map((command) => `  - ${command}`),
				]),
		"---",
		"",
		"## Requirement",
		"",
		requirement,
		"",
		"## Criterion",
		"",
		criterion,
		"",
	].join("\n");

const writeTask = (root: string, draft: TaskDraft): void => {
	const directory = join(root, "task", draft.id);
	mkdirSync(directory, { recursive: true });
	writeFileSync(join(directory, "record.md"), taskRecordOf(draft));
	writeFileSync(
		join(directory, "runtime.json"),
		`${JSON.stringify({ version: 1, status: 1, message: [] })}\n`,
	);
};

const configOf = (sandbox: Sandbox, params: ConfigParams): string => {
	const config = {
		version: 1,
		directory: "client",
		mission: { kind: "file", root: "root" },
		llm: {
			model: "anthropic/claude-sonnet-4-6",
			variables: [keyVariable],
			base_url: `http://${sandbox.fake}:8080`,
		},
		platform: { container: { network: params.network ?? sandbox.network } },
		git: gitIdentity,
		worker: [{ kind: "coder", selector: { worker: "coder" } }],
		...params.override,
	};
	return JSON.stringify(config, null, "\t");
};

const setupOf = (sandbox: Sandbox, params: ConfigParams = {}): ClientSetup => {
	const base = join(sandbox.directory, "setup");
	mkdirSync(base);
	const setup = {
		root: join(base, "root"),
		client: join(base, "client"),
		config: join(base, "client.json"),
		remote: makeRemote(base),
	};
	mkdirSync(setup.root);
	writeFileSync(setup.config, configOf(sandbox, params));
	return setup;
};

const fileBindingOf = (setup: ClientSetup): string =>
	`file://${setup.remote}#main`;

const run = (setup: ClientSetup): Promise<Run> =>
	runClient(["run", "--config", setup.config]);

const unconnectedLine =
	"Error: unable to connect to Podman socket: failed to connect: ssh: handshake failed: EOF";
const droppedFile = "dropped.log";
const sessionCommand = "session";
const removeCommand = "rm";
const fakePodmanScript = [
	"#!/bin/sh",
	"name=$1",
	'case " $* " in',
	`*" ${sessionEntryPath} "*) name=${sessionCommand} ;;`,
	"esac",
	"key=$(printf '%s\\n' \"$@\" | cksum | cut -d' ' -f1)",
	'if [ "$FAKE_PODMAN_DROP" = always ] || [ "$FAKE_PODMAN_DROP" = "$name" ] || mkdir "$FAKE_PODMAN_SEEN/$key" 2>/dev/null; then',
	`\tprintf '%s\\n' "$name" >> "$FAKE_PODMAN_SEEN/${droppedFile}"`,
	`\techo "${unconnectedLine}" >&2`,
	"\texit 125",
	"fi",
	'PATH="$FAKE_PODMAN_PATH" exec podman "$@"',
	"",
].join("\n");

const fakePodmanOf = (sandbox: Sandbox): FakePodman => {
	const bin = join(sandbox.directory, "podman-bin");
	const seen = join(sandbox.directory, "podman-seen");
	mkdirSync(bin);
	mkdirSync(seen);
	writeFileSync(join(bin, "podman"), fakePodmanScript);
	chmodSync(join(bin, "podman"), 0o755);
	return {
		seen,
		env: {
			PATH: `${bin}${delimiter}${process.env.PATH}`,
			FAKE_PODMAN_PATH: process.env.PATH ?? "",
			FAKE_PODMAN_SEEN: seen,
		},
	};
};

const droppedListOf = (fake: FakePodman): string[] =>
	existsSync(join(fake.seen, droppedFile))
		? completeLineListOf(readFileSync(join(fake.seen, droppedFile), "utf8"))
		: [];

const lineListOf = (text: string): string[] =>
	text.split("\n").filter((line) => line !== "");

const outcomeListOf = (result: Run): Record<string, string>[] =>
	lineListOf(result.stdout).map((line) => JSON.parse(line));

const fileListOf = (directory: string): string[] =>
	existsSync(directory)
		? readdirSync(directory, { recursive: true, withFileTypes: true })
				.filter((entry) => entry.isFile())
				.map((entry) => relative(directory, join(entry.parentPath, entry.name)))
				.sort()
		: [];

const statusOf = (root: string, taskId: string): number =>
	JSON.parse(readFileSync(join(root, "task", taskId, "runtime.json"), "utf8"))
		.status;

const errorOf = (record: string): string =>
	record.slice(record.indexOf("## Error") + "## Error".length).trim();

const verificationListOf = (root: string): string[] =>
	recordListOf(root, "evidence").filter((record) =>
		record.includes("\nverification:\n"),
	);

const validate = async (root: string): Promise<string> => {
	const result = await runContract(["validate", root]);
	assert.equal(result.status, 0, result.stderr);
	return result.stdout;
};

const userTextListOf = (request: Request | undefined): string[] =>
	partListOf(request)
		.filter((part) => part.role === "user" && part.type === "text")
		.map((part) => part.text);

const assistantTextListOf = (request: Request | undefined): string[] =>
	partListOf(request)
		.filter((part) => part.role === "assistant" && part.type === "text")
		.map((part) => part.text);

const blockListOf = (request: Request): ContentBlock[] =>
	request.messageList.flatMap((message) =>
		typeof message.content === "string" ? [] : message.content,
	);

const textOfContent = (content: unknown): string =>
	Array.isArray(content)
		? content.map((block) => String(block?.text ?? "")).join("")
		: String(content ?? "");

const toolResultTextOf = (sandbox: Sandbox, command: string): string => {
	const blockList = requestListOf(sandbox).flatMap(blockListOf);
	const call = blockList.find(
		(block) => block.type === "tool_use" && block.input?.command === command,
	);
	const result = blockList.find(
		(block) =>
			block.type === "tool_result" &&
			call !== undefined &&
			block.tool_use_id === call.id,
	);
	return textOfContent(result?.content);
};

const stateSendBackListOf = (sandbox: Sandbox, taskId: string): string[] => {
	const heading = `# Task: Task ${taskId.slice(-2)}`;
	const last = requestListOf(sandbox)
		.filter((request) => userTextListOf(request)[0]?.includes(heading))
		.at(-1);
	return userTextListOf(last).filter((text) => text.startsWith(stateSendBack));
};

const sessionFileListIn = (setup: ClientSetup): string[] =>
	fileListOf(join(setup.client, "execution")).filter(
		(name) => name.includes("/session/") && name.endsWith(".jsonl"),
	);

const outputEvidenceListOf = (root: string): string[] =>
	recordListOf(root, "evidence").filter((record) =>
		record.includes("name: Agent output"),
	);

const snapshotOf = (root: string): string[] =>
	fileListOf(root).map((name) => {
		const path = join(root, name);
		return `${name}\n${readFileSync(path, "utf8")}`;
	});

describe("client run", { concurrency: clientRunLimit }, () => {
	before(buildImage);
	keepFailedSandbox();

	test("happy case: takes an available task, runs the agent and the verification in one container, and completes the task", async () => {
		await using sandbox = await sandboxOf(workStepList);
		const setup = setupOf(sandbox);
		writeTask(setup.root, {
			id: firstTaskId,
			binding: fileBindingOf(setup),
			verification: [helloCommand, markerCommand],
		});
		const result = await run(setup);
		assert.equal(result.status, 0, result.stderr);
		assert.equal(result.stderr, "");
		const [line, ...rest] = outcomeListOf(result);
		assert.deepEqual(rest, []);
		assert.equal(line?.task_id, firstTaskId);
		assert.equal(line?.outcome, "completed");
		assert.match(line?.execution_id ?? "", /^execution_/);
		const validated = await validate(setup.root);
		assert.match(validated, new RegExp(`${firstTaskId}: completed`));
		assert.match(validated, /execution_\w+: completed/);
		const [execution, ...otherExecution] = recordListOf(
			setup.root,
			"execution",
		);
		assert.deepEqual(otherExecution, []);
		assert.match(execution ?? "", workerIdLine);
		assert.match(execution ?? "", /^platform: container$/m);
		assert.match(execution ?? "", /^ended_at: \d+$/m);
		assert.equal(errorOf(execution ?? ""), "");
		const verificationList = verificationListOf(setup.root);
		assert.equal(verificationList.length, 2);
		for (const command of [helloCommand, markerCommand]) {
			const evidence = verificationList.find((record) =>
				record.includes(`  command: ${command}\n`),
			);
			assert.ok(evidence, command);
			assert.match(evidence, new RegExp(`^name: ${command}$`, "m"));
			assert.match(evidence, /^ {2}exit_code: 0$/m);
		}
		const outputEvidence = recordListOf(setup.root, "evidence").find((record) =>
			record.includes("name: Agent output"),
		);
		assert.match(outputEvidence ?? "", /\/file\/output\.md$/m);
		const rootFileList = fileListOf(setup.root);
		assert.ok(
			rootFileList.some((name) => name.endsWith("/file/output.md")),
			rootFileList.join("\n"),
		);
		assert.ok(
			!rootFileList.some((name) => name.endsWith(".jsonl")),
			rootFileList.join("\n"),
		);
		const firstText = partListOf(requestListOf(sandbox)[0])
			.map((part) => part.text)
			.join("\n");
		for (const text of [
			requirement,
			criterion,
			helloCommand,
			markerCommand,
			outputPath,
		]) {
			assert.ok(firstText.includes(text), text);
		}
		const [copy, ...otherCopy] = readdirSync(join(setup.client, "repository"));
		assert.deepEqual(otherCopy, []);
		assert.equal(
			git([
				"-C",
				join(setup.client, "repository", copy ?? ""),
				"config",
				"extensions.preciousObjects",
			]).trim(),
			"true",
		);
		assert.deepEqual(await containerListOn(sandbox), []);
	});

	test("edge case: a command that fails makes the task blocked, and its output, with the standard error joined in order, is in the file that its evidence links", async () => {
		await using sandbox = await sandboxOf(workStepList);
		const setup = setupOf(sandbox);
		writeTask(setup.root, {
			id: firstTaskId,
			binding: fileBindingOf(setup),
			verification: ["echo out && echo err >&2 && test -f missing.txt"],
		});
		const result = await run(setup);
		assert.equal(result.status, 0, result.stderr);
		assert.equal(outcomeListOf(result)[0]?.outcome, "blocked");
		assert.equal(statusOf(setup.root, firstTaskId), -1);
		const [evidence] = verificationListOf(setup.root);
		assert.match(evidence ?? "", /^ {2}exit_code: 1$/m);
		const output = fileListOf(setup.root).find((name) =>
			name.endsWith("/file/verification/1.txt"),
		);
		assert.ok(output);
		assert.match(evidence ?? "", /\/file\/verification\/1\.txt$/m);
		assert.equal(readFileSync(join(setup.root, output), "utf8"), "out\nerr\n");
		await validate(setup.root);
	});

	test("edge case: a repository binding whose protocol is not file is refused before the agent starts", async () => {
		await using sandbox = await sandboxOf([]);
		const setup = setupOf(sandbox);
		const bindingList = [
			{
				id: firstTaskId,
				binding: "git@github.com:kanthorlabs/example.git#main",
				protocol: "ssh",
			},
			{
				id: secondTaskId,
				binding: "https://github.com/kanthorlabs/example.git#main",
				protocol: "https",
			},
		];
		for (const item of bindingList) {
			writeTask(setup.root, { ...item, verification: [helloCommand] });
		}
		const result = await run(setup);
		assert.equal(result.status, 0, result.stderr);
		assert.deepEqual(
			outcomeListOf(result).map((line) => [line.task_id, line.outcome]),
			bindingList.map((item) => [item.id, "blocked"]),
		);
		const executionList = recordListOf(setup.root, "execution");
		for (const item of bindingList) {
			const execution = executionList.find((record) =>
				record.includes(`task_id: ${item.id}`),
			);
			assert.match(execution ?? "", /^platform: container$/m);
			assert.equal(
				errorOf(execution ?? ""),
				`error.repository.protocol.refused\n${JSON.stringify({ protocol: item.protocol })}`,
			);
		}
		assert.deepEqual(requestListOf(sandbox), []);
		assert.deepEqual(await containerListOn(sandbox), []);
		await validate(setup.root);
	});

	test("edge case: each podman command that cannot connect to the engine is run again, and the task completes, and an engine that never answers is reported as unavailable", async () => {
		await using sandbox = await sandboxOf(workStepList);
		const setup = setupOf(sandbox);
		writeTask(setup.root, {
			id: firstTaskId,
			binding: fileBindingOf(setup),
			verification: [helloCommand],
		});
		const fake = fakePodmanOf(sandbox);
		const result = await runClient(["run", "--config", setup.config], {
			env: fake.env,
		});
		assert.equal(result.status, 0, result.stderr);
		assert.equal(result.stderr, "");
		assert.equal(outcomeListOf(result)[0]?.outcome, "completed");
		const droppedList = droppedListOf(fake);
		for (const command of [
			"ps",
			"run",
			"exec",
			sessionCommand,
			removeCommand,
		]) {
			assert.ok(droppedList.includes(command), `${command}: ${droppedList}`);
		}
		writeTask(setup.root, {
			id: secondTaskId,
			binding: fileBindingOf(setup),
			verification: [helloCommand],
		});
		const down = await runClient(["run", "--config", setup.config], {
			env: { ...fake.env, FAKE_PODMAN_DROP: "always" },
		});
		assert.equal(down.status, 1, down.stdout);
		assert.equal(down.stdout, "");
		assert.ok(
			down.stderr.startsWith(
				`error.container.engine.unavailable ${JSON.stringify({ reason: unconnectedLine })}`,
			),
			down.stderr,
		);
		assert.equal(statusOf(setup.root, secondTaskId), 1);
	});

	test("edge case: a stop while the session of the agent waits to connect again starts no session after it, and the container is removed", async () => {
		await using sandbox = await sandboxOf(workStepList);
		const setup = setupOf(sandbox);
		writeTask(setup.root, {
			id: firstTaskId,
			binding: fileBindingOf(setup),
			verification: [helloCommand],
		});
		const fake = fakePodmanOf(sandbox);
		const client = startClient(["run", "--config", setup.config], {
			env: { ...fake.env, FAKE_PODMAN_DROP: sessionCommand },
		});
		const wait = new Wait({ source: client });
		while (!droppedListOf(fake).includes(sessionCommand)) {
			await wait.next();
		}
		client.child.kill("SIGTERM");
		const result = await endOf(client);
		assert.equal(result.status, 0, result.stderr);
		assert.deepEqual(
			outcomeListOf(result).map((line) => [line.task_id, line.outcome]),
			[[firstTaskId, "blocked"]],
		);
		const droppedList = droppedListOf(fake);
		const removedAt = droppedList.indexOf(removeCommand);
		assert.notEqual(removedAt, -1, String(droppedList));
		assert.ok(
			!droppedList.slice(removedAt).includes(sessionCommand),
			String(droppedList),
		);
		assert.deepEqual(await containerListOn(sandbox), []);
	});

	test("edge case: two clients that start at the same moment never take the same task", async () => {
		await using sandbox = await sandboxOf(workStepList);
		const setup = setupOf(sandbox);
		writeTask(setup.root, {
			id: firstTaskId,
			binding: fileBindingOf(setup),
			verification: [helloCommand],
		});
		const second = join(sandbox.directory, "setup", "second.json");
		writeFileSync(
			second,
			readFileSync(setup.config, "utf8").replace(
				'"directory": "client"',
				'"directory": "second"',
			),
		);
		const resultList = await Promise.all([
			startClient(["run", "--config", setup.config]).result,
			startClient(["run", "--config", second]).result,
		]);
		for (const result of resultList) {
			assert.equal(result.status, 0, result.stderr);
		}
		assert.deepEqual(
			resultList.map((result) => lineListOf(result.stdout).length).sort(),
			[0, 1],
		);
		assert.equal(recordListOf(setup.root, "execution").length, 1);
		assert.equal(statusOf(setup.root, firstTaskId), 3);
	});

	test("edge case: a lock whose holder died, and the break of a breaker that died, are taken over", async () => {
		await using sandbox = await sandboxOf(workStepList);
		const setup = setupOf(sandbox);
		writeTask(setup.root, {
			id: firstTaskId,
			binding: fileBindingOf(setup),
			verification: [helloCommand],
		});
		const lock = join(setup.root, "task", firstTaskId, ".lock");
		const breaker = join(setup.root, "task", firstTaskId, ".lock-break-dead");
		const deadAt = Date.now() - 60_000;
		mkdirSync(lock);
		writeFileSync(
			join(lock, "owner.json"),
			JSON.stringify({ token: "dead", pid: 999999, at: deadAt }),
		);
		mkdirSync(breaker);
		utimesSync(breaker, deadAt / 1000, deadAt / 1000);
		const result = await run(setup);
		assert.equal(result.status, 0, result.stderr);
		assert.equal(outcomeListOf(result)[0]?.outcome, "completed");
		assert.equal(statusOf(setup.root, firstTaskId), 3);
		assert.deepEqual(
			readdirSync(join(setup.root, "task", firstTaskId)).filter((name) =>
				name.startsWith("."),
			),
			[],
		);
	});

	test("edge case: an output with a blocker, an output with remaining work and a missing output end the execution at once with no verification", async () => {
		const blockerOutput = outputOf({
			summary: "Read the repository.",
			remaining: "",
			blocker: "A ruling on the file name.",
		});
		const remainingOutput = outputOf({
			summary: "Started the file.",
			remaining: "- The content of the file.",
			blocker: "",
		});
		await using sandbox = await sandboxOf([
			{ tool: "write", input: { path: outputPath, content: blockerOutput } },
			{ text: "done" },
			{
				tool: "write",
				input: { path: outputPath, content: remainingOutput },
			},
			{ text: "done" },
			{ text: "done" },
			{ text: "done" },
			{ text: "done" },
		]);
		const setup = setupOf(sandbox);
		for (const id of [firstTaskId, secondTaskId, thirdTaskId]) {
			writeTask(setup.root, {
				id,
				binding: fileBindingOf(setup),
				verification: [helloCommand],
			});
		}
		const result = await run(setup);
		assert.equal(result.status, 0, result.stderr);
		assert.deepEqual(
			outcomeListOf(result).map((line) => line.outcome),
			["blocked", "blocked", "blocked"],
		);
		const executionList = recordListOf(setup.root, "execution");
		assert.deepEqual(
			executionList.map((record) => errorOf(record).split("\n")[0]),
			[
				"error.output.verdict.blocker",
				"error.output.verdict.remaining",
				"error.output.verdict.incorrect",
			],
		);
		assert.match(
			errorOf(executionList[2] ?? ""),
			/^error\.output\.verdict\.incorrect\n\{"code":\["error\.output\.file\.missing"\]\}$/,
		);
		assert.deepEqual(verificationListOf(setup.root), []);
		assert.equal(
			recordListOf(setup.root, "evidence").filter((record) =>
				record.includes("name: Agent output"),
			).length,
			2,
		);
		await validate(setup.root);
	});

	test("edge case: a secret in the output file, in a key or a value of a JSON line that a command prints, or in a private key block of several lines that a command prints, never reaches the root", async () => {
		const secretOutput = outputOf({
			summary: `Added the key. STRIPE_SECRET: ${stripeValue}`,
			remaining: "",
			blocker: "",
		});
		await using sandbox = await sandboxOf([
			{ tool: "write", input: { path: outputPath, content: secretOutput } },
			{
				tool: "write",
				input: {
					path: "/work/key.json",
					content: [
						JSON.stringify({ [githubToken]: "the key" }),
						JSON.stringify({ key: `${keyBodyLine}\n${privateKeyTail}` }),
						"",
					].join("\n"),
				},
			},
			{ tool: "write", input: { path: "/work/key.pem", content: keyText } },
			commitStep,
			{ text: "done" },
		]);
		const setup = setupOf(sandbox);
		writeTask(setup.root, {
			id: firstTaskId,
			binding: fileBindingOf(setup),
			verification: ["cat key.json", "cat key.pem"],
		});
		const result = await run(setup);
		assert.equal(result.status, 0, result.stderr);
		const command = fileListOf(setup.root).find((name) =>
			name.endsWith("/file/verification/1.txt"),
		);
		assert.ok(command);
		assert.ok(
			readFileSync(join(setup.root, command), "utf8").includes(
				"redacted.secret.github_token",
			),
		);
		const key = fileListOf(setup.root).find((name) =>
			name.endsWith("/file/verification/2.txt"),
		);
		assert.ok(key);
		assert.equal(
			readFileSync(join(setup.root, key), "utf8"),
			`The key follows.\n${keyMark}\n`,
		);
		const output = fileListOf(setup.root).find((name) =>
			name.endsWith("/file/output.md"),
		);
		assert.ok(output);
		assert.ok(
			readFileSync(join(setup.root, output), "utf8").includes(
				"redacted.secret.env_file_secret",
			),
		);
		const secretList = [stripeValue, githubToken, keyBodyLine, ...keyBodyList];
		for (const text of snapshotOf(setup.root)) {
			const found = secretList.filter((secret) => text.includes(secret));
			assert.deepEqual(found, [], text.split("\n")[0]);
		}
	});

	test("edge case: a worker that is not ready takes no task", async () => {
		await using sandbox = await sandboxOf([]);
		const network = `${sandbox.network}-missing`;
		const setup = setupOf(sandbox, { network });
		writeTask(setup.root, {
			id: firstTaskId,
			binding: fileBindingOf(setup),
			verification: [helloCommand],
		});
		const result = await run(setup);
		assert.equal(result.status, 1, result.stderr);
		assert.equal(result.stdout, "");
		assert.deepEqual(lineListOf(result.stderr), [
			`error.container.network.unknown ${JSON.stringify({ network })}`,
		]);
		assert.equal(statusOf(setup.root, firstTaskId), 1);
		assert.deepEqual(recordListOf(setup.root, "execution"), []);
	});

	test("edge case: a client that cannot run exits with 1 and leaves the root unchanged", async () => {
		await using sandbox = await sandboxOf([]);
		const setup = setupOf(sandbox);
		writeTask(setup.root, {
			id: firstTaskId,
			binding: fileBindingOf(setup),
			verification: [helloCommand],
		});
		const before = snapshotOf(setup.root);
		const file = setup.config;
		symlinkSync(setup.root, join(dirname(file), "root-link"));
		symlinkSync(
			join(setup.root, "task", "client"),
			join(dirname(file), "dangling-link"),
		);
		writeFileSync(join(dirname(file), "plain-file"), "");
		mkdirSync(join(dirname(file), "read-only"), { mode: 0o555 });
		const caseList: ConfigCase[] = [
			{
				override: {},
				file: join(sandbox.directory, "missing.json"),
				line: `${join(sandbox.directory, "missing.json")}: error.client.config.missing {"reason":"ENOENT"}`,
			},
			{
				override: {},
				text: '{\n\t"version": 1,\n\t"directory": client\n}\n',
				file,
				line: `${file}: error.client.config.invalid {"line":3,"column":15}`,
			},
			{
				override: {},
				text: '{\r\t"version": 1,\r\n\t"directory": client\r}\r',
				file,
				line: `${file}: error.client.config.invalid {"line":3,"column":15}`,
			},
			{
				override: {},
				text: "",
				file,
				line: `${file}: error.client.config.invalid {"line":1,"column":1}`,
			},
			...[
				"root",
				"root/task/client",
				".",
				"root-link/client",
				"dangling-link",
			].map((directory) => ({
				override: { directory },
				file,
				line: `${file}: error.client.config.invalid {"path":["directory"]}`,
			})),
			{
				override: { directory: "plain-file" },
				file,
				line: `${join(dirname(file), "plain-file")}: error.client.directory.invalid {"reason":"EEXIST"}`,
			},
			{
				override: { directory: "read-only" },
				file,
				line: `${join(dirname(file), "read-only", ".lock")}: error.client.directory.invalid {"reason":"EACCES"}`,
			},
			{
				override: { extra: 1 },
				file,
				line: `${file}: error.client.config.invalid {"path":["extra"]}`,
			},
			{
				override: { llm: { model: "anthropic/claude-sonnet-4-6" } },
				file,
				line: `${file}: error.client.config.invalid {"path":["llm","variables"]}`,
			},
			{
				override: {
					worker: [
						{ kind: "coder", selector: JSON.parse('{"__proto__":"x"}') },
					],
				},
				file,
				line: `${file}: error.client.config.invalid {"path":["worker","0","selector","__proto__"]}`,
			},
			{
				override: { worker: [] },
				file,
				line: `${file}: error.client.worker.missing`,
			},
			{
				override: { platform: {} },
				file,
				line: `${file}: error.client.platform.missing`,
			},
			{
				override: { git: undefined },
				file,
				line: `${file}: error.client.config.invalid {"path":["git"]}`,
			},
			...["Kanthor<D", "KanthorD."].map((name) => ({
				override: { git: { ...gitIdentity, name } },
				file,
				line: `${file}: error.client.config.invalid {"path":["git","name"]}`,
			})),
			...[
				"kanthord",
				"kanthord @example.com",
				"kanthord@example.com.",
				"'kanthord@example.com",
			].map((email) => ({
				override: { git: { ...gitIdentity, email } },
				file,
				line: `${file}: error.client.config.invalid {"path":["git","email"]}`,
			})),
			...timingCaseList.map((timingCase) => ({
				override: { timing: timingCase.timing },
				file,
				line: `${file}: error.client.config.invalid ${JSON.stringify({ path: ["timing", ...timingCase.path] })}`,
			})),
		];
		for (const item of caseList) {
			writeFileSync(
				setup.config,
				item.text ?? configOf(sandbox, { override: item.override }),
			);
			const result = await runClient(["run", "--config", item.file]);
			assert.equal(result.status, 1, item.line);
			assert.equal(result.stdout, "", item.line);
			assert.deepEqual(lineListOf(result.stderr), [item.line]);
			assert.deepEqual(snapshotOf(setup.root), before, item.line);
		}
		writeFileSync(setup.config, configOf(sandbox, {}));
		writeFileSync(join(setup.root, "task", "unknown"), "text");
		const broken = snapshotOf(setup.root);
		const result = await run(setup);
		assert.equal(result.status, 1);
		assert.equal(result.stdout, "");
		assert.deepEqual(lineListOf(result.stderr), [
			"task/unknown: error.directory.task.unknown_name",
		]);
		assert.deepEqual(snapshotOf(setup.root), broken);
	});

	test("edge case: an output file that breaks its form is sent back once, and the agent continues one session file", async () => {
		await using sandbox = await sandboxOf([
			outputStepOf(brokenOutput),
			doneStep,
			helloStep,
			commitStep,
			outputStepOf(finishedOutput),
			doneStep,
		]);
		const setup = setupOf(sandbox);
		writeTask(setup.root, {
			id: firstTaskId,
			binding: fileBindingOf(setup),
			verification: [helloCommand],
		});
		const result = await run(setup);
		assert.equal(result.status, 0, result.stderr);
		assert.equal(outcomeListOf(result)[0]?.outcome, "completed");
		const second = requestListOf(sandbox)[2];
		const [prompt, sendBack, ...rest] = userTextListOf(second);
		assert.deepEqual(rest, []);
		assert.ok(prompt?.includes(requirement), prompt);
		assert.ok(assistantTextListOf(second).includes("done"));
		assert.ok(sendBack?.startsWith(outputSendBack), sendBack);
		for (const line of [
			'- error.output.section.unknown {"heading":"Claim"}',
			'- error.output.summary.empty {"path":"summary"}',
		]) {
			assert.ok(sendBack?.split("\n").includes(line), line);
		}
		const [session, ...otherSession] = sessionFileListIn(setup);
		assert.deepEqual(otherSession, []);
		const headerList = readFileSync(
			join(setup.client, "execution", session ?? ""),
			"utf8",
		)
			.split("\n")
			.filter((line) => line.startsWith('{"type":"session"'));
		assert.equal(headerList.length, 1);
		await validate(setup.root);
	});

	test("edge case: an output file that stays broken ends incorrect after two send-backs, and no line of an error holds a raw line separator", async () => {
		const separatedOutput = `${brokenOutput}\n## Col${lineSeparator}umn\n\nText.\n`;
		await using sandbox = await sandboxOf([
			outputStepOf(brokenOutput),
			doneStep,
			outputStepOf(separatedOutput),
			doneStep,
			outputStepOf(separatedOutput),
			doneStep,
		]);
		const setup = setupOf(sandbox);
		writeTask(setup.root, {
			id: firstTaskId,
			binding: fileBindingOf(setup),
			verification: [helloCommand],
		});
		const result = await run(setup);
		assert.equal(result.status, 0, result.stderr);
		assert.equal(outcomeListOf(result)[0]?.outcome, "blocked");
		const [execution] = recordListOf(setup.root, "execution");
		const error = errorOf(execution ?? "");
		assert.match(
			error,
			/^error\.output\.verdict\.incorrect\n\{"code":\["error\.output\.[a-z_.]+"(,"error\.output\.[a-z_.]+")*\]\}$/,
		);
		assert.ok(error.includes("error.output.summary.empty"), error);
		assert.ok(!error.includes(lineSeparator), error);
		const requestList = requestListOf(sandbox);
		assert.equal(requestList.length, 6);
		const promptList = userTextListOf(requestList.at(-1));
		assert.equal(promptList.length, 3);
		const third = promptList[2] ?? "";
		assert.ok(third.includes('{"heading":"Col\\u2028umn"}'), third);
		assert.ok(!third.includes(lineSeparator), third);
		assert.deepEqual(verificationListOf(setup.root), []);
		assert.deepEqual(outputEvidenceListOf(setup.root), []);
		await validate(setup.root);
	});

	test("edge case: a change that is not committed is sent back once, and the agent commits it with the identity of client.json", async () => {
		const logCommand = "git log -1 --format='%an <%ae>'";
		await using sandbox = await sandboxOf([
			helloStep,
			outputStepOf(finishedOutput),
			doneStep,
			commitStep,
			bashStepOf(logCommand),
			doneStep,
		]);
		const setup = setupOf(sandbox);
		writeTask(setup.root, {
			id: firstTaskId,
			binding: fileBindingOf(setup),
			verification: [helloCommand],
		});
		const result = await run(setup);
		assert.equal(result.status, 0, result.stderr);
		assert.equal(outcomeListOf(result)[0]?.outcome, "completed");
		const sendBack = userTextListOf(requestListOf(sandbox)[3])[1] ?? "";
		assert.ok(sendBack.startsWith(stateSendBack), sendBack);
		assert.ok(sendBack.split("\n").includes("- ?? hello.txt"), sendBack);
		const verificationList = verificationListOf(setup.root);
		assert.equal(verificationList.length, 1);
		assert.match(verificationList[0] ?? "", /^ {2}exit_code: 0$/m);
		assert.equal(
			toolResultTextOf(sandbox, logCommand).trim(),
			`${gitIdentity.name} <${gitIdentity.email}>`,
		);
		await validate(setup.root);
	});

	test("edge case: a change that stays uncommitted ends uncommitted after two send-backs", async () => {
		await using sandbox = await sandboxOf([
			helloStep,
			outputStepOf(finishedOutput),
			doneStep,
			doneStep,
			doneStep,
		]);
		const setup = setupOf(sandbox);
		writeTask(setup.root, {
			id: firstTaskId,
			binding: fileBindingOf(setup),
			verification: [helloCommand],
		});
		const result = await run(setup);
		assert.equal(result.status, 0, result.stderr);
		assert.equal(outcomeListOf(result)[0]?.outcome, "blocked");
		const [execution] = recordListOf(setup.root, "execution");
		assert.equal(
			errorOf(execution ?? ""),
			`error.execution.directory.uncommitted\n${JSON.stringify({ file: ["hello.txt"], file_count: 1 })}`,
		);
		const promptList = userTextListOf(requestListOf(sandbox).at(-1));
		assert.equal(promptList.length, 3);
		assert.equal(outputEvidenceListOf(setup.root).length, 1);
		assert.deepEqual(verificationListOf(setup.root), []);
		await validate(setup.root);
	});

	test("edge case: a setting of the agent hides no change from the state check, and the check runs no program of the agent", async () => {
		const fsmonitorCommand = "test -e /tmp/fsmonitor-marker; echo $?";
		const caseList = [
			{
				id: firstTaskId,
				hide: "echo x > hidden.txt && echo hidden.txt >> .git/info/exclude",
				line: "- ?? hidden.txt",
				fix: ["git add --force hidden.txt && git commit --quiet --message x"],
			},
			{
				id: secondTaskId,
				hide: "echo x > hidden.txt && git config status.showUntrackedFiles no",
				line: "- ?? hidden.txt",
				fix: [commitCommand],
			},
			{
				id: thirdTaskId,
				hide: "echo changed >> README.md && git update-index --assume-unchanged README.md",
				line: "-  M README.md",
				fix: [
					"git update-index --no-assume-unchanged README.md && git commit --quiet --all --message x",
				],
			},
			{
				id: fourthTaskId,
				hide: "mkdir sub && echo '*' > sub/.gitignore && echo x > sub/hidden.txt",
				line: "- !! sub/hidden.txt, ignored by sub/.gitignore, which is not committed",
				fix: ["rm -rf sub"],
			},
			{
				id: fifthTaskId,
				hide: "echo changed >> README.md && printf '#!/bin/sh\\ntouch /tmp/fsmonitor-marker\\n' > /tmp/fsmonitor && chmod +x /tmp/fsmonitor && git config core.fsmonitor /tmp/fsmonitor",
				line: "-  M README.md",
				fix: [
					fsmonitorCommand,
					"git config --unset core.fsmonitor && git commit --quiet --all --message x",
				],
			},
		];
		const stepList = caseList.flatMap((item) => [
			bashStepOf(item.hide),
			outputStepOf(finishedOutput),
			doneStep,
			...item.fix.map(bashStepOf),
			doneStep,
		]);
		await using sandbox = await sandboxOf(stepList);
		const setup = setupOf(sandbox);
		for (const item of caseList) {
			writeTask(setup.root, {
				id: item.id,
				binding: fileBindingOf(setup),
				verification: [],
			});
		}
		const result = await run(setup);
		assert.equal(result.status, 0, result.stderr);
		assert.deepEqual(
			outcomeListOf(result).map((line) => [line.task_id, line.outcome]),
			caseList.map((item) => [item.id, "completed"]),
		);
		for (const item of caseList) {
			const sendBackList = stateSendBackListOf(sandbox, item.id);
			assert.equal(sendBackList.length, 1, item.id);
			const lineList = sendBackList[0]?.split("\n") ?? [];
			assert.ok(lineList.includes(item.line), `${item.line}\n${lineList}`);
		}
		assert.equal(toolResultTextOf(sandbox, fsmonitorCommand).trim(), "1");
		await validate(setup.root);
	});

	test("edge case: a HEAD that does not descend from the position is sent back, then ends unreadable", async () => {
		await using sandbox = await sandboxOf([
			outputStepOf(finishedOutput),
			orphanStepOf("other-1"),
			doneStep,
			orphanStepOf("other-2"),
			doneStep,
			orphanStepOf("other-3"),
			doneStep,
		]);
		const setup = setupOf(sandbox);
		writeTask(setup.root, {
			id: firstTaskId,
			binding: fileBindingOf(setup),
			verification: [helloCommand],
		});
		const result = await run(setup);
		assert.equal(result.status, 0, result.stderr);
		assert.equal(outcomeListOf(result)[0]?.outcome, "blocked");
		const sendBack = userTextListOf(requestListOf(sandbox)[3])[1] ?? "";
		assert.ok(
			sendBack.includes("HEAD is not a descendant of the commit of the task"),
			sendBack,
		);
		const [execution] = recordListOf(setup.root, "execution");
		assert.equal(
			errorOf(execution ?? ""),
			`error.execution.directory.unreadable\n${JSON.stringify({ reason: "not_a_descendant" })}`,
		);
		assert.deepEqual(verificationListOf(setup.root), []);
		await validate(setup.root);
	});

	test("edge case: the output file and the state check each keep their own count of send-backs", async () => {
		await using sandbox = await sandboxOf([
			outputStepOf(brokenOutput),
			doneStep,
			helloStep,
			outputStepOf(finishedOutput),
			doneStep,
			outputStepOf(brokenOutput),
			doneStep,
			outputStepOf(finishedOutput),
			doneStep,
			outputStepOf(brokenOutput),
			doneStep,
		]);
		const setup = setupOf(sandbox);
		writeTask(setup.root, {
			id: firstTaskId,
			binding: fileBindingOf(setup),
			verification: [helloCommand],
		});
		const result = await run(setup);
		assert.equal(result.status, 0, result.stderr);
		assert.equal(outcomeListOf(result)[0]?.outcome, "blocked");
		const [execution] = recordListOf(setup.root, "execution");
		assert.match(
			errorOf(execution ?? ""),
			/^error\.output\.verdict\.incorrect\n/,
		);
		const promptList = userTextListOf(requestListOf(sandbox).at(-1));
		assert.equal(promptList.length, 5);
		assert.deepEqual(
			promptList.slice(1).map((text) => text.startsWith(outputSendBack)),
			[true, false, true, false],
		);
		assert.deepEqual(
			promptList.slice(1).map((text) => text.startsWith(stateSendBack)),
			[false, true, false, true],
		);
		assert.deepEqual(outputEvidenceListOf(setup.root), []);
		await validate(setup.root);
	});

	test("edge case: a file that a committed rule ignores is clean, and the work is not sent back", async () => {
		await using sandbox = await sandboxOf([
			bashStepOf(
				"printf 'gen/\\nnode_modules/\\n' > .gitignore && git add .gitignore && git commit --quiet --message ignore && mkdir -p gen node_modules/x && echo x > gen/out.txt && echo x > node_modules/x/i.js",
			),
			outputStepOf(finishedOutput),
			doneStep,
		]);
		const setup = setupOf(sandbox);
		writeTask(setup.root, {
			id: firstTaskId,
			binding: fileBindingOf(setup),
			verification: ["test -f gen/out.txt"],
		});
		const result = await run(setup);
		assert.equal(result.status, 0, result.stderr);
		assert.equal(outcomeListOf(result)[0]?.outcome, "completed");
		assert.equal(userTextListOf(requestListOf(sandbox).at(-1)).length, 1);
		await validate(setup.root);
	});
});
