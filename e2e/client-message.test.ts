import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
	chmodSync,
	cpSync,
	existsSync,
	mkdirSync,
	mkdtempDisposableSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join, resolve } from "node:path";
import { before, describe, test } from "node:test";
import {
	type AgentProcess,
	buildImage,
	holdCommandOf,
	type Run,
	releaseHold,
	runClient,
	startClient,
	Wait,
	type WaitParams,
} from "./support/agent.ts";
import {
	bashStepOf,
	type ClientSetup,
	commitStep,
	configOf,
	doneStep,
	errorOf,
	fileListOf,
	freezeOutside,
	helloStep,
	lineListOf,
	outcomeListOf,
	outputStep,
	recordListOf,
	runtimePathOf,
	setupOf,
	shortTiming,
	taskLockOf,
	validate,
	waitForMarker,
} from "./support/client.ts";
import {
	keepFailedSandbox,
	type Sandbox,
	type Script,
	type Step,
	sandboxOf,
} from "./support/sandbox.ts";
import {
	amazonKey,
	keyBodyLine,
	privateKeyHead,
	privateKeyTail,
} from "./support/secret-case.ts";
import { completeLineListOf } from "./support/transcript.ts";

interface MessageTask {
	id: string;
	verification: string[];
	github?: boolean;
}

interface GhPlace {
	bin: string;
	log: string;
	pr: string;
	body: string;
	release: string;
}

interface QueueEvent {
	type: string;
	steering?: string[];
}

interface MessageSetup extends ClientSetup {
	gh: GhPlace;
}

interface Sent {
	task_id: string;
	execution_id: string;
	message_id: string;
}

interface StoredMessage {
	id: string;
	execution_id: string;
	text: string;
	created_at: number;
}

interface StoredRuntime {
	status: number;
	message: StoredMessage[];
}

interface RefusedCase {
	name: string;
	example: string;
	taskId: string;
	text: string;
	code: string;
	change?: (root: string) => void;
}

interface SendParams {
	taskId: string;
	text: string;
	isSeparated?: boolean;
}

const clientRunLimit = 1;
const firstTaskId = "task_01M9AJMSG0Q3V5X7Z9B1D3F5H1";
const secondTaskId = "task_01M9AJMSG0Q3V5X7Z9B1D3F5H2";
const severalTaskId = "task_01M9AJMHTSTP4MSNE988NTZ5J4";
const severalExecutionId = "execution_01M9AJMHTXM09FX6HGNTWQ77XQ";
const severalStartedAt = 1765098000000;
const unknownTaskId = "task_01M9AJMSG0Q3V5X7Z9B1D3F5H9";
const availableTaskId = "task_01M97XEYRA9D1B7D0JV2Y94545";
const completedTaskId = "task_01M97XEYRDEXXFFW2QQCVZ46F3";
const githubRepository = "git@github.com:example/repo.git#main";
const helloCommand = "test -f hello.txt";
const agentMarker = "agent-marker";
const verifyMarker = "verify-marker";
const eventFile = "event.jsonl";
const queueEventType = "queue_update";
const waitStep = bashStepOf(holdCommandOf(`/output/${agentMarker}`));
const onceVerifyOf = (check: string): string =>
	`test -f /tmp/verified || { touch /tmp/verified && ${holdCommandOf(`/output/${verifyMarker}`)}; }; ${check}`;
const messageTextLimit = 65_536;
const messageWaitLimit = 100;
const fakeGh = resolve(import.meta.dirname, "fake", "gh.ts");
const exampleDirectory = resolve(
	import.meta.dirname,
	"..",
	"contracts",
	"example",
);
const statusByName = { available: 1 };
const idLength = 26;
const gitOptionList = [
	"-c",
	"user.name=Person",
	"-c",
	"user.email=person@example.com",
];

const writeStepOf = (name: string): Step => ({
	tool: "write",
	input: { path: `/work/${name}`, content: `${name}\n` },
});

const workStepList: Step[] = [helloStep, commitStep, outputStep, doneStep];

const spareList: Step[] = [doneStep, doneStep, doneStep, doneStep];

const git = (argumentList: string[]): string =>
	execFileSync("git", [...gitOptionList, ...argumentList], {
		encoding: "utf8",
		env: {
			PATH: process.env.PATH,
			GIT_CONFIG_NOSYSTEM: "1",
			GIT_CONFIG_GLOBAL: "/dev/null",
		},
	});

const ghPlaceOf = (sandbox: Sandbox): GhPlace => {
	const directory = join(sandbox.directory, "gh");
	const bin = join(directory, "bin");
	mkdirSync(bin, { recursive: true });
	writeFileSync(
		join(bin, "gh"),
		`#!/bin/sh\nexec "${process.execPath}" "${fakeGh}" "$@"\n`,
	);
	chmodSync(join(bin, "gh"), 0o755);
	return {
		bin,
		log: join(directory, "gh.log"),
		pr: join(directory, "pr.json"),
		body: join(directory, "body.md"),
		release: join(directory, "create-release"),
	};
};

const messageSetupOf = (sandbox: Sandbox): MessageSetup => ({
	...setupOf(sandbox, shortTiming),
	gh: ghPlaceOf(sandbox),
});

const yamlOf = (text: string): string => JSON.stringify(text);

const taskRecordOf = (setup: ClientSetup, task: MessageTask): string =>
	[
		"---",
		"version: 1",
		`id: ${task.id}`,
		`name: Add hello ${task.id.slice(-2)}`,
		"label:",
		"  worker: coder",
		"bindings:",
		`  repository: ${yamlOf(`file://${setup.remote}#main`)}`,
		...(task.github === true
			? ["externals:", `  github.repository: ${yamlOf(githubRepository)}`]
			: []),
		...(task.verification.length === 0
			? ["verification: []"]
			: [
					"verification:",
					...task.verification.map((command) => `  - ${yamlOf(command)}`),
				]),
		"---",
		"",
		"## Requirement",
		"",
		"Write the file hello.txt at the top of the repository.",
		"",
		"## Criterion",
		"",
		"The file exists.",
		"",
	].join("\n");

const writeMessageTask = (setup: ClientSetup, task: MessageTask): void => {
	const directory = join(setup.root, "task", task.id);
	mkdirSync(directory, { recursive: true });
	writeFileSync(join(directory, "record.md"), taskRecordOf(setup, task));
	writeFileSync(
		join(directory, "runtime.json"),
		`${JSON.stringify({ version: 1, status: statusByName.available, message: [] })}\n`,
	);
};

const startMessageRun = (
	setup: MessageSetup,
	env: Record<string, string> = {},
): AgentProcess =>
	startClient(["run", "--config", setup.config], {
		env: {
			PATH: `${setup.gh.bin}${delimiter}${process.env.PATH}`,
			FAKE_GH_LOG: setup.gh.log,
			FAKE_GH_PR: setup.gh.pr,
			FAKE_GH_BODY: setup.gh.body,
			...env,
		},
	});

const send = (config: string, params: SendParams): Promise<Run> =>
	runClient([
		"message",
		"--config",
		config,
		params.taskId,
		...(params.isSeparated === false ? [] : ["--"]),
		params.text,
	]);

const requireSent = (result: Run, taskId: string): Sent => {
	assert.equal(result.status, 0, result.stderr);
	assert.equal(result.stderr, "");
	const sent: Sent = JSON.parse(result.stdout);
	assert.deepEqual(Object.keys(sent), [
		"task_id",
		"execution_id",
		"message_id",
	]);
	assert.equal(sent.task_id, taskId);
	assert.ok(sent.execution_id.startsWith("execution_"), result.stdout);
	assert.equal(sent.message_id.length, "message_".length + idLength);
	return sent;
};

const storedRuntimeOf = (root: string, taskId: string): StoredRuntime =>
	JSON.parse(readFileSync(runtimePathOf(root, taskId), "utf8"));

const waitForTake = async (
	root: string,
	taskId: string,
	params: WaitParams,
): Promise<void> => {
	const wait = new Wait(params);
	while (!(storedRuntimeOf(root, taskId).message.length === 0)) {
		await wait.next();
	}
};

const releaseGh = (setup: MessageSetup, count: number): void => {
	writeFileSync(`${setup.gh.release}.${count}`, "");
};

const queuedCountOf = (path: string): number => {
	const text = existsSync(path) ? readFileSync(path, "utf8") : "";
	return (
		lineListOf(text.slice(0, text.lastIndexOf("\n") + 1))
			.map((line): QueueEvent => JSON.parse(line))
			.filter((event) => event.type === queueEventType)
			.at(-1)?.steering?.length ?? 0
	);
};

const eventPathOf = (marker: string): string =>
	join(dirname(dirname(marker)), eventFile);

const waitForQueued = async (
	path: string,
	count: number,
	params: WaitParams,
): Promise<void> => {
	const wait = new Wait(params);
	while (!(queuedCountOf(path) >= count)) {
		await wait.next();
	}
};

const requireValid = async (root: string): Promise<void> => {
	const result = await validate(root);
	assert.equal(result.status, 0, result.stderr);
};

const ghCallListOf = (setup: MessageSetup): string[][] =>
	existsSync(setup.gh.log)
		? completeLineListOf(readFileSync(setup.gh.log, "utf8")).map((line) =>
				JSON.parse(line),
			)
		: [];

const ghCommandListOf = (setup: MessageSetup): string[] =>
	ghCallListOf(setup).map((call) => call.slice(0, 2).join(" "));

const waitForGh = async (
	setup: MessageSetup,
	count: number,
	params: WaitParams,
): Promise<void> => {
	const wait = new Wait(params);
	while (
		!(
			ghCommandListOf(setup).filter((command) => command === "pr create")
				.length >= count
		)
	) {
		await wait.next();
	}
};

const lineOf = (result: Run, taskId: string): Record<string, string> =>
	outcomeListOf(result).find((line) => line.task_id === taskId) ?? {};

const linkedTextOf = (root: string, record: string): string => {
	const link =
		record
			.split("\n")
			.find((line) => line.startsWith("link: "))
			?.slice("link: ".length) ?? "";
	return readFileSync(
		join(root, decodeURIComponent(link.slice("file:///".length))),
		"utf8",
	);
};

const evidenceTextListOf = (root: string, name: string): string[] =>
	recordListOf(root, "evidence")
		.filter((record) => record.includes(`\nname: ${name}\n`))
		.map((record) => linkedTextOf(root, record));

const verificationListOf = (root: string): string[] =>
	recordListOf(root, "evidence")
		.filter((record) => record.includes("\nverification:\n"))
		.map((record) =>
			record
				.split("\n")
				.filter(
					(line) =>
						line.startsWith("  exit_code: ") || line.startsWith("  round: "),
				)
				.map((line) => line.trim())
				.join(" "),
		);

const executionOf = (root: string, taskId: string): string =>
	recordListOf(root, "execution")
		.filter((record) => record.includes(`\ntask_id: ${taskId}\n`))
		.at(-1) ?? "";

const requestTextListOf = (sandbox: Sandbox): string[] =>
	lineListOf(readFileSync(sandbox.log, "utf8"));

const requireCompleted = async (
	result: Run,
	setup: ClientSetup,
): Promise<void> => {
	assert.equal(result.status, 0, result.stderr);
	assert.equal(lineOf(result, firstTaskId).outcome, "completed", result.stdout);
	assert.deepEqual(storedRuntimeOf(setup.root, firstTaskId).message, []);
	await requireValid(setup.root);
};

const branchHeadOf = (remote: string, taskId: string): string => {
	const branchList = lineListOf(
		git([
			"-C",
			remote,
			"for-each-ref",
			"--format=%(refname:strip=2)",
			"refs/heads",
		]),
	).filter((branch) => branch.includes(taskId));
	assert.equal(branchList.length, 1, JSON.stringify(branchList));
	return git(["-C", remote, "rev-parse", `refs/heads/${branchList[0]}`]).trim();
};

const fileListAt = (remote: string, commit: string): string[] =>
	lineListOf(git(["-C", remote, "ls-tree", "--name-only", commit]));

const writePauseConfig = (directory: string): void => {
	writeFileSync(
		join(directory, "client.json"),
		configOf({ network: "kanthord-none", fake: "kanthord-none" }),
	);
};

const severalRuntimeOf = (root: string): Record<string, unknown> =>
	JSON.parse(readFileSync(runtimePathOf(root, severalTaskId), "utf8"));

const writeSeveralRuntime = (
	root: string,
	runtime: Record<string, unknown>,
): void => {
	writeFileSync(runtimePathOf(root, severalTaskId), JSON.stringify(runtime));
};

const endSeveralExecution = (root: string): void => {
	const path = join(
		root,
		"task",
		severalTaskId,
		"execution",
		severalExecutionId,
		"record.md",
	);
	writeFileSync(
		path,
		readFileSync(path, "utf8").replace(
			"heartbeat_at: 1765098010000\n",
			"heartbeat_at: 1765098010000\nended_at: 1765098020000\n",
		),
	);
};

const fillMessage = (root: string): void =>
	writeSeveralRuntime(root, {
		...severalRuntimeOf(root),
		message: Array.from({ length: messageWaitLimit }, (_item, position) => ({
			id: `message_01M9AJMHTZ3Q8V6K2N4P7R9${String(position).padStart(3, "0")}`,
			execution_id: severalExecutionId,
			text: `message ${position}`,
			created_at: severalStartedAt + position,
		})),
	});

const pauseSeveral = (root: string): void =>
	writeSeveralRuntime(root, { ...severalRuntimeOf(root), status: -2 });

const amazonKeyText = Array.from({ length: 3100 }, () => amazonKey).join(" ");

const keyBlock = [
	privateKeyHead,
	keyBodyLine,
	keyBodyLine,
	privateKeyTail,
].join("\n");

const refusedCaseList: RefusedCase[] = [
	{
		name: "a task that does not exist",
		example: "several",
		taskId: unknownTaskId,
		text: "use the v2 endpoint",
		code: `error.mission.task.unknown {"task":"${unknownTaskId}"}`,
	},
	{
		name: "an available task",
		example: "available",
		taskId: availableTaskId,
		text: "use the v2 endpoint",
		code: `error.mission.task.not_executing {"task":"${availableTaskId}","status":1}`,
	},
	{
		name: "a paused task",
		example: "several",
		taskId: severalTaskId,
		text: "use the v2 endpoint",
		code: `error.mission.task.not_executing {"task":"${severalTaskId}","status":-2}`,
		change: pauseSeveral,
	},
	{
		name: "a completed task",
		example: "completed",
		taskId: completedTaskId,
		text: "use the v2 endpoint",
		code: `error.mission.task.not_executing {"task":"${completedTaskId}","status":3}`,
	},
	{
		name: "an executing task whose last execution ended, between close and release",
		example: "several",
		taskId: severalTaskId,
		text: "use the v2 endpoint",
		code: `error.mission.execution.missing {"task":"${severalTaskId}"}`,
		change: endSeveralExecution,
	},
	{
		name: "a text that is empty after the trim",
		example: "several",
		taskId: severalTaskId,
		text: " \n\t ",
		code: 'error.mission.input.invalid {"path":["text"]}',
	},
	{
		name: "a text over the limit",
		example: "several",
		taskId: severalTaskId,
		text: "x".repeat(messageTextLimit + 1),
		code: `error.mission.message.too_large {"limit":${messageTextLimit}}`,
	},
	{
		name: "a text under the limit that the redaction makes longer than it",
		example: "several",
		taskId: severalTaskId,
		text: amazonKeyText,
		code: `error.mission.message.too_large {"limit":${messageTextLimit}}`,
	},
	{
		name: "the message after the limit of waiting messages",
		example: "several",
		taskId: severalTaskId,
		text: "use the v2 endpoint",
		code: `error.mission.message.too_many {"limit":${messageWaitLimit}}`,
		change: fillMessage,
	},
];

describe("client message", { concurrency: clientRunLimit }, () => {
	before(buildImage);
	keepFailedSandbox();

	test("happy case: a message sent during a tool call enters the next request, the heartbeat takes it from the root, and the execution keeps it as evidence", async () => {
		const script: Step[] = [waitStep, ...workStepList, ...spareList];
		await using sandbox = await sandboxOf(script);
		const setup = messageSetupOf(sandbox);
		writeMessageTask(setup, {
			id: firstTaskId,
			verification: [helloCommand],
		});
		const client = startMessageRun(setup);
		const source = { source: client };
		const marker = await waitForMarker(setup, agentMarker, source);
		const text = "use the v2 endpoint";
		using frozen = await freezeOutside(
			client,
			taskLockOf(setup.root, firstTaskId),
		);
		const sent = requireSent(
			await send(setup.config, { taskId: firstTaskId, text }),
			firstTaskId,
		);
		const stored = storedRuntimeOf(setup.root, firstTaskId).message;
		frozen.thaw();
		assert.deepEqual(
			stored.map((message) => [message.id, message.execution_id, message.text]),
			[[sent.message_id, sent.execution_id, text]],
		);
		await waitForTake(setup.root, firstTaskId, source);
		await requireValid(setup.root);
		await waitForQueued(eventPathOf(marker), 1, source);
		releaseHold(marker);
		const result = await client.result;
		await requireCompleted(result, setup);
		assert.equal(lineOf(result, firstTaskId).execution_id, sent.execution_id);
		const requestList = requestTextListOf(sandbox);
		assert.equal(
			requestList.findIndex((request) => request.includes(text)),
			1,
		);
		assert.deepEqual(evidenceTextListOf(setup.root, "Message"), [text]);
		assert.deepEqual(evidenceTextListOf(setup.root, "Undelivered message"), []);
	});

	test("edge case: a task that cannot take a message, and a text that breaks a limit, are refused with one line and leave the root unchanged", async () => {
		using temporary = mkdtempDisposableSync(
			join(tmpdir(), "kanthord-message-"),
		);
		const directory = temporary.path;
		writePauseConfig(directory);
		const failureList: string[] = [];
		for (const refused of refusedCaseList) {
			const root = join(directory, "root");
			rmSync(root, { recursive: true, force: true });
			cpSync(join(exampleDirectory, refused.example), root, {
				recursive: true,
			});
			refused.change?.(root);
			const beforeList = fileListOf(root).map(
				(name) => `${name}\n${readFileSync(join(root, name), "utf8")}`,
			);
			const result = await send(join(directory, "client.json"), {
				taskId: refused.taskId,
				text: refused.text,
			});
			const afterList = fileListOf(root).map(
				(name) => `${name}\n${readFileSync(join(root, name), "utf8")}`,
			);
			const isRefused =
				result.status === 1 &&
				result.stdout === "" &&
				result.stderr === `${refused.code}\n` &&
				JSON.stringify(beforeList) === JSON.stringify(afterList);
			if (!isRefused) {
				failureList.push(
					`${refused.name}: ${result.status} ${result.stdout} ${result.stderr}`,
				);
			}
		}
		assert.deepEqual(failureList, []);
	});

	test("edge case: two messages sent during the verification start a round, which runs the verification again before the one pull request", async () => {
		const script: Step[] = [...workStepList, ...spareList];
		await using sandbox = await sandboxOf(script);
		const setup = messageSetupOf(sandbox);
		writeMessageTask(setup, {
			id: firstTaskId,
			verification: [onceVerifyOf(helloCommand)],
			github: true,
		});
		const client = startMessageRun(setup);
		const source = { source: client };
		const marker = await waitForMarker(setup, verifyMarker, source);
		const firstText = "A".repeat(messageTextLimit);
		const secondText = "B".repeat(messageTextLimit);
		requireSent(
			await send(setup.config, { taskId: firstTaskId, text: firstText }),
			firstTaskId,
		);
		requireSent(
			await send(setup.config, { taskId: firstTaskId, text: secondText }),
			firstTaskId,
		);
		await waitForTake(setup.root, firstTaskId, source);
		releaseHold(marker);
		const result = await client.result;
		await requireCompleted(result, setup);
		assert.ok(
			requestTextListOf(sandbox).some(
				(request) =>
					request.includes(firstText) &&
					request.indexOf(firstText) < request.indexOf(secondText),
			),
		);
		assert.deepEqual(evidenceTextListOf(setup.root, "Message"), [
			firstText,
			secondText,
		]);
		assert.deepEqual(verificationListOf(setup.root), [
			"exit_code: 0 round: 0",
			"exit_code: 0 round: 1",
		]);
		assert.deepEqual(ghCommandListOf(setup), ["pr list", "pr create"]);
		assert.equal(
			lineOf(result, firstTaskId).pr,
			"https://github.com/example/repo/pull/1",
		);
	});

	test("edge case: a message sent during the publish starts a round after the pull request, and the round updates the same pull request", async () => {
		const script: Step[] = [
			...workStepList,
			writeStepOf("second.txt"),
			commitStep,
			...spareList,
		];
		await using sandbox = await sandboxOf(script);
		const setup = messageSetupOf(sandbox);
		writeMessageTask(setup, {
			id: firstTaskId,
			verification: [helloCommand],
			github: true,
		});
		const client = startMessageRun(setup, {
			FAKE_GH_CREATE_RELEASE: setup.gh.release,
		});
		const source = { source: client };
		await waitForGh(setup, 1, source);
		requireSent(
			await send(setup.config, {
				taskId: firstTaskId,
				text: "add second.txt",
			}),
			firstTaskId,
		);
		await waitForTake(setup.root, firstTaskId, source);
		releaseGh(setup, 1);
		const result = await client.result;
		await requireCompleted(result, setup);
		const link = "https://github.com/example/repo/pull/1";
		assert.equal(lineOf(result, firstTaskId).pr, link);
		assert.deepEqual(ghCommandListOf(setup), [
			"pr list",
			"pr create",
			"pr view",
			"pr view",
			"pr list",
			"pr edit",
		]);
		assert.equal(ghCallListOf(setup)[5]?.[2], link);
		assert.equal(JSON.parse(readFileSync(setup.gh.pr, "utf8")).length, 1);
		assert.ok(
			fileListAt(
				setup.remote,
				branchHeadOf(setup.remote, firstTaskId),
			).includes("second.txt"),
		);
		assert.deepEqual(
			recordListOf(setup.root, "evidence").filter((record) =>
				record.includes("\nname: Pull request\n"),
			).length,
			1,
		);
	});

	test("edge case: after the pull request is merged, a question is answered with no push, and a change ends the execution as blocked with no push", async () => {
		const script: Script = {
			"Task: Add hello H1": [
				...workStepList,
				{ text: "The pull request is merged, so nothing changes." },
				...spareList,
			],
			"Task: Add hello H2": [
				...workStepList,
				writeStepOf("second.txt"),
				commitStep,
				...spareList,
			],
		};
		await using sandbox = await sandboxOf(script);
		const setup = messageSetupOf(sandbox);
		for (const id of [firstTaskId, secondTaskId]) {
			writeMessageTask(setup, {
				id,
				verification: [helloCommand],
				github: true,
			});
		}
		const client = startMessageRun(setup, {
			FAKE_GH_CREATE_RELEASE: setup.gh.release,
			FAKE_GH_PR_STATE: "MERGED",
		});
		const source = { source: client };
		await waitForGh(setup, 1, source);
		const question = "is the pull request merged?";
		requireSent(
			await send(setup.config, { taskId: firstTaskId, text: question }),
			firstTaskId,
		);
		const firstHead = branchHeadOf(setup.remote, firstTaskId);
		await waitForTake(setup.root, firstTaskId, source);
		releaseGh(setup, 1);
		await waitForGh(setup, 2, source);
		requireSent(
			await send(setup.config, {
				taskId: secondTaskId,
				text: "add second.txt",
			}),
			secondTaskId,
		);
		const secondHead = branchHeadOf(setup.remote, secondTaskId);
		await waitForTake(setup.root, secondTaskId, source);
		releaseGh(setup, 2);
		const result = await client.result;
		assert.equal(result.status, 0, result.stderr);
		assert.equal(lineOf(result, firstTaskId).outcome, "completed");
		assert.equal(lineOf(result, secondTaskId).outcome, "blocked");
		assert.equal(branchHeadOf(setup.remote, firstTaskId), firstHead);
		assert.equal(branchHeadOf(setup.remote, secondTaskId), secondHead);
		assert.ok(!fileListAt(setup.remote, secondHead).includes("second.txt"));
		assert.equal(
			errorOf(executionOf(setup.root, secondTaskId)),
			'error.git_host.pr.terminal\n{"link":"https://github.com/example/repo/pull/2","state":"merged"}',
		);
		assert.ok(!ghCommandListOf(setup).includes("pr edit"));
		assert.ok(
			requestTextListOf(sandbox).some(
				(request) =>
					request.includes(question) &&
					request.includes("https://github.com/example/repo/pull/1 is merged"),
			),
		);
		await requireValid(setup.root);
	});

	test("edge case: a message that waits when the task is paused becomes the evidence Undelivered message", async () => {
		const script: Step[] = [waitStep, ...workStepList, ...spareList];
		await using sandbox = await sandboxOf(script);
		const setup = messageSetupOf(sandbox);
		writeMessageTask(setup, {
			id: firstTaskId,
			verification: [helloCommand],
		});
		const client = startMessageRun(setup);
		await waitForMarker(setup, agentMarker, { source: client });
		const text = "stop after this";
		using frozen = await freezeOutside(
			client,
			taskLockOf(setup.root, firstTaskId),
		);
		requireSent(
			await send(setup.config, { taskId: firstTaskId, text }),
			firstTaskId,
		);
		await requireValid(setup.root);
		const paused = await runClient([
			"pause",
			"--config",
			setup.config,
			firstTaskId,
		]);
		assert.equal(paused.status, 0, paused.stderr);
		await requireValid(setup.root);
		frozen.thaw();
		const result = await client.result;
		assert.equal(result.status, 0, result.stderr);
		assert.equal(lineOf(result, firstTaskId).outcome, "blocked");
		assert.deepEqual(evidenceTextListOf(setup.root, "Undelivered message"), [
			text,
		]);
		assert.deepEqual(evidenceTextListOf(setup.root, "Message"), []);
		assert.deepEqual(storedRuntimeOf(setup.root, firstTaskId).message, []);
		await requireValid(setup.root);
	});

	test("edge case: a message sent during a verification that fails starts a round before the end, and the round fixes the work", async () => {
		const script: Step[] = [
			...workStepList,
			writeStepOf("fixed.txt"),
			commitStep,
			...spareList,
		];
		await using sandbox = await sandboxOf(script);
		const setup = messageSetupOf(sandbox);
		writeMessageTask(setup, {
			id: firstTaskId,
			verification: [onceVerifyOf("test -f fixed.txt")],
		});
		const client = startMessageRun(setup);
		const source = { source: client };
		const marker = await waitForMarker(setup, verifyMarker, source);
		const text = "add fixed.txt";
		requireSent(
			await send(setup.config, { taskId: firstTaskId, text }),
			firstTaskId,
		);
		await waitForTake(setup.root, firstTaskId, source);
		releaseHold(marker);
		const result = await client.result;
		await requireCompleted(result, setup);
		assert.deepEqual(verificationListOf(setup.root), [
			"exit_code: 1 round: 0",
			"exit_code: 0 round: 1",
		]);
		assert.deepEqual(evidenceTextListOf(setup.root, "Message"), [text]);
	});

	test("edge case: a private key block of several lines never reaches the root, a request or the session, and a text that starts with a dash needs the separator", async () => {
		const script: Step[] = [waitStep, ...workStepList, ...spareList];
		await using sandbox = await sandboxOf(script);
		const setup = messageSetupOf(sandbox);
		writeMessageTask(setup, {
			id: firstTaskId,
			verification: [helloCommand],
		});
		const client = startMessageRun(setup);
		const source = { source: client };
		const marker = await waitForMarker(setup, agentMarker, source);
		using frozen = await freezeOutside(
			client,
			taskLockOf(setup.root, firstTaskId),
		);
		requireSent(
			await send(setup.config, { taskId: firstTaskId, text: keyBlock }),
			firstTaskId,
		);
		const dashText = "-x keep the flag";
		requireSent(
			await send(setup.config, { taskId: firstTaskId, text: dashText }),
			firstTaskId,
		);
		const runtimeText = readFileSync(
			runtimePathOf(setup.root, firstTaskId),
			"utf8",
		);
		const unseparated = await send(setup.config, {
			taskId: firstTaskId,
			text: "-y",
			isSeparated: false,
		});
		assert.equal(unseparated.status, 2);
		assert.equal(unseparated.stdout, "");
		assert.ok(unseparated.stderr.startsWith("Usage:"), unseparated.stderr);
		assert.equal(
			readFileSync(runtimePathOf(setup.root, firstTaskId), "utf8"),
			runtimeText,
		);
		frozen.thaw();
		await waitForQueued(eventPathOf(marker), 2, source);
		releaseHold(marker);
		const result = await client.result;
		await requireCompleted(result, setup);
		const textList = [
			runtimeText,
			readFileSync(sandbox.log, "utf8"),
			...fileListOf(setup.root).map((name) =>
				readFileSync(join(setup.root, name), "utf8"),
			),
			...fileListOf(setup.client)
				.filter((name) => name.includes("/session/"))
				.map((name) => readFileSync(join(setup.client, name), "utf8")),
		];
		for (const line of [privateKeyHead, keyBodyLine, privateKeyTail]) {
			assert.ok(
				textList.every((text) => !text.includes(line)),
				line,
			);
		}
		assert.ok(
			requestTextListOf(sandbox).some((request) => request.includes(dashText)),
		);
	});

	test("edge case: two messages sent in one heartbeat period both enter, in the order of the commands", async () => {
		const script: Step[] = [waitStep, ...workStepList, ...spareList];
		await using sandbox = await sandboxOf(script);
		const setup = messageSetupOf(sandbox);
		writeMessageTask(setup, {
			id: firstTaskId,
			verification: [helloCommand],
		});
		const client = startMessageRun(setup);
		const source = { source: client };
		const marker = await waitForMarker(setup, agentMarker, source);
		const textList = ["first: use the v2 endpoint", "second: keep v1 too"];
		using frozen = await freezeOutside(
			client,
			taskLockOf(setup.root, firstTaskId),
		);
		for (const text of textList) {
			requireSent(
				await send(setup.config, { taskId: firstTaskId, text }),
				firstTaskId,
			);
		}
		frozen.thaw();
		await waitForQueued(eventPathOf(marker), textList.length, source);
		releaseHold(marker);
		const result = await client.result;
		await requireCompleted(result, setup);
		assert.ok(
			requestTextListOf(sandbox).some(
				(request) =>
					request.includes(textList[0] ?? "") &&
					request.indexOf(textList[0] ?? "") <
						request.indexOf(textList[1] ?? ""),
			),
		);
		assert.deepEqual(evidenceTextListOf(setup.root, "Message"), textList);
	});
});
