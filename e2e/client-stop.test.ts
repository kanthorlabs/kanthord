import assert from "node:assert/strict";
import {
	chmodSync,
	cpSync,
	mkdirSync,
	mkdtempDisposableSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	renameSync,
	rmSync,
	statSync,
	symlinkSync,
	utimesSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { after, before, describe, test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import {
	type AgentProcess,
	containerListOn,
	type Run,
	runClient,
	type Sandbox,
	type Step,
	sandboxOf,
	startClient,
} from "./support/agent.ts";
import {
	bashStepOf,
	type ClientSetup,
	commitStep,
	configOf,
	doneStep,
	editUnderLock,
	errorOf,
	fileBindingOf,
	helloStep,
	lineListOf,
	numberOf,
	outcomeListOf,
	outputStep,
	recordListOf,
	recordPathListOf,
	releaseBusyClientTurn,
	runtimeOf,
	runtimePathOf,
	sessionFileListIn,
	setupOf,
	shortTiming,
	startRun,
	takeBusyClientTurn,
	textOf,
	validate,
	waitForMarker,
} from "./support/client.ts";
import { takeLock } from "./support/lock.ts";

interface PauseRoot {
	config: string;
	root: string;
}

interface StopCase {
	sandbox: Sandbox;
	setup: ClientSetup;
	client: AgentProcess;
}

interface Stop {
	code: string;
	limit: number;
}

interface UnreadLock {
	name: string;
	age: number;
	wait: number;
	lockMode: number;
	ownerMode: number;
}

interface PauseRun {
	name: string;
	stepList: Step[];
	verification: string[];
	marker: string;
}

const clientRunLimit = 1;
const firstTaskId = "task_01M97XEYRA9D1B7D0JV2Y94551";
const secondTaskId = "task_01M97XEYRA9D1B7D0JV2Y94552";
const unknownTaskId = "task_01M97XEYRA9D1B7D0JV2Y94559";
const brokenTaskId = "task_01M97XEYRA9D1B7D0JV2Y94553";
const executingTaskId = "task_01M9AJMHTSTP4MSNE988NTZ5J4";
const brokenExecutionId = "execution_01M97XEYRA9D1B7D0JV2Y94554";
const agentMarker = "agent-marker";
const verifyMarker = "verify-marker";
const agentMarkerStep = bashStepOf(`touch /output/${agentMarker} && sleep 60`);
const verifyCommand = `touch /work/${verifyMarker} && sleep 600`;
const helloCommand = "test -f hello.txt";
const stopLimit = 15_000;
const staleAge = 30_000;
const staleWait = 3_000;
const pauseLimit = 15_000;
const unreadLockList: UnreadLock[] = [
	{
		name: "older than the stale age",
		age: 2 * staleAge,
		wait: 0,
		lockMode: 0o755,
		ownerMode: 0o000,
	},
	{
		name: "left by a holder under umask 0400",
		age: 2 * staleAge,
		wait: 0,
		lockMode: 0o377,
		ownerMode: 0o266,
	},
	{
		name: "younger than the stale age",
		age: staleAge - staleWait,
		wait: staleWait - 1_000,
		lockMode: 0o755,
		ownerMode: 0o000,
	},
];
const leaseLimit = 3_600_000;
const leaseMargin = 1_000;
const graceLimit = 60_000;
const millisecondPerSecond = 1000;
const heartbeatPeriod =
	(shortTiming.heartbeat_period_second ?? 0) * millisecondPerSecond;
const heartbeatMargin = 2_000;
const heartbeatHoldSecond =
	(heartbeatPeriod + heartbeatMargin) / millisecondPerSecond;
const heartbeatStopLimit = heartbeatPeriod + stopLimit;
const workerIdPattern = /^worker_[0-9A-HJKMNP-TV-Z]{26}$/;
const exampleDirectory = resolve(
	import.meta.dirname,
	"..",
	"contracts",
	"example",
);
const signalList: NodeJS.Signals[] = ["SIGTERM", "SIGINT", "SIGHUP"];
const startDelayList = [0, 300, 1000, 2000];
const statusByName = {
	paused: -2,
	blocked: -1,
	available: 1,
	executing: 2,
	completed: 3,
};

const workStepList: Step[] = [helloStep, commitStep, outputStep, doneStep];

interface LinkedPlace {
	place: string;
	code: string;
}

interface RefusedRoot extends LinkedPlace {
	root: string;
}

const assertPauseRefused = async (
	config: string,
	refused: RefusedRoot,
): Promise<void> => {
	const result = await pauseOf(config, executingTaskId);
	assert.equal(result.status, 1, `${refused.place}: ${result.stdout}`);
	assert.equal(result.stdout, "", refused.place);
	assert.ok(
		result.stderr.includes(refused.code),
		`${refused.place}: ${result.stderr}`,
	);
	const validated = await validate(refused.root);
	assert.equal(validated.status, 1, `${refused.place}: ${validated.stdout}`);
	assert.ok(
		validated.stderr.includes(refused.code),
		`${refused.place}: ${validated.stderr}`,
	);
};

const fileTextListIn = (directory: string): string[] =>
	readdirSync(directory, { recursive: true, withFileTypes: true })
		.filter((entry) => entry.isFile())
		.map((entry) => join(entry.parentPath, entry.name))
		.sort()
		.map((path) => `${path}\n${readFileSync(path, "utf8")}`);

interface TaskShape {
	id: string;
	verification: string[];
}

const startCase = (sandbox: Sandbox, verification: string[]): StopCase => {
	const setup = setupOf(sandbox, shortTiming);
	writeTaskOf(setup, { id: firstTaskId, verification });
	return { sandbox, setup, client: startRun(setup) };
};

const writeTaskOf = (setup: ClientSetup, shape: TaskShape): void => {
	const directory = join(setup.root, "task", shape.id);
	mkdirSync(directory, { recursive: true });
	writeFileSync(
		join(directory, "record.md"),
		[
			"---",
			"version: 1",
			`id: ${shape.id}`,
			`name: Task ${shape.id.slice(-2)}`,
			"label:",
			"  worker: coder",
			"bindings:",
			`  repository: '${fileBindingOf(setup)}'`,
			...(shape.verification.length === 0
				? ["verification: []"]
				: [
						"verification:",
						...shape.verification.map((command) => `  - '${command}'`),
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
		].join("\n"),
	);
	writeFileSync(
		join(directory, "runtime.json"),
		`${JSON.stringify({ version: 1, status: 1, message: [] })}\n`,
	);
};

const executionOf = (setup: ClientSetup, taskId: string): string => {
	const record = recordListOf(setup.root, "execution").find((item) =>
		item.includes(`\ntask_id: ${taskId}\n`),
	);
	assert.ok(record, `no execution of ${taskId}`);
	return record;
};

const assertNoLease = (setup: ClientSetup, taskId: string): void => {
	const runtime = runtimeOf(setup.root, taskId);
	assert.equal(runtime.worker_id, undefined, JSON.stringify(runtime));
	assert.equal(runtime.visible_at, undefined, JSON.stringify(runtime));
};

const endOf = async (client: AgentProcess, limit: number): Promise<Run> => {
	const timer = new AbortController();
	try {
		return await Promise.race([
			client.result,
			sleep(limit, undefined, { signal: timer.signal }).then(() => {
				client.child.kill("SIGKILL");
				throw new Error(`no end within ${limit} ms\n${client.output.stderr}`);
			}),
		]);
	} finally {
		timer.abort();
	}
};

const assertStopped = async (stopCase: StopCase, stop: Stop): Promise<Run> => {
	const result = await endOf(stopCase.client, stop.limit);
	assert.equal(result.status, 0, result.stderr);
	const [line, ...rest] = outcomeListOf(result);
	assert.deepEqual(rest, []);
	assert.equal(line?.task_id, firstTaskId);
	assert.equal(line?.outcome, "blocked");
	const error = errorOf(executionOf(stopCase.setup, firstTaskId));
	assert.equal(error.split("\n")[0], stop.code, error);
	assertNoLease(stopCase.setup, firstTaskId);
	assert.deepEqual(await containerListOn(stopCase.sandbox), []);
	const validated = await validate(stopCase.setup.root);
	assert.equal(validated.status, 0, validated.stdout);
	return result;
};

const pauseOf = (config: string, taskId: string): Promise<Run> =>
	runClient(["pause", "--config", config, taskId]);

const runningExecutionPathOf = (setup: ClientSetup): string => {
	const path = recordPathListOf(setup.root, "execution").find(
		(item) => !readFileSync(item, "utf8").includes("\nended_at: "),
	);
	assert.ok(path, "no running execution");
	return path;
};

const backdate = (text: string, past: number): string =>
	text
		.split("\n")
		.filter((line) => !line.startsWith("heartbeat_at: "))
		.map((line) =>
			line.startsWith("started_at: ")
				? `started_at: ${past}\nheartbeat_at: ${past}`
				: line,
		)
		.join("\n");

const pauseRootOf = (example: string, directory: string): PauseRoot => {
	const root = join(directory, "root");
	cpSync(join(exampleDirectory, example), root, { recursive: true });
	const config = join(directory, "client.json");
	writeFileSync(
		config,
		configOf({ network: "kanthord-none", fake: "kanthord-none" }),
	);
	return { config, root };
};

const expireClientLock = (setup: ClientSetup): void => {
	const owner = join(setup.client, ".lock", "owner.json");
	const draft = `${owner}.test`;
	writeFileSync(
		draft,
		JSON.stringify({
			...JSON.parse(readFileSync(owner, "utf8")),
			visible_at: Date.now() - 1000,
		}),
	);
	renameSync(draft, owner);
};

const writeBrokenTask = (root: string): string[] => {
	const taskDirectory = join(root, "task", brokenTaskId);
	const executionDirectory = join(
		taskDirectory,
		"execution",
		brokenExecutionId,
	);
	mkdirSync(taskDirectory, { recursive: true });
	mkdirSync(executionDirectory, { recursive: true });
	writeFileSync(join(taskDirectory, "record.md"), "broken\n");
	writeFileSync(
		join(taskDirectory, "runtime.json"),
		`${JSON.stringify({ version: 1, status: 1, message: [] })}\n`,
	);
	writeFileSync(
		join(executionDirectory, "record.md"),
		[
			"---",
			"version: 1",
			`id: ${brokenExecutionId}`,
			`task_id: ${brokenTaskId}`,
			"worker_id: worker_01M97XEYR9ZQ8N5M2J7H9XCVAB",
			"platform: elsewhere",
			"started_at: 1765094400000",
			"evidence: []",
			"---",
			"",
			"## Error",
			"",
		].join("\n"),
	);
	return [
		`task/${brokenTaskId}/record.md`,
		`task/${brokenTaskId}/execution/${brokenExecutionId}/record.md`,
	];
};

const executionTableOf = (setup: ClientSetup): string =>
	join(dirname(runtimePathOf(setup.root, firstTaskId)), "execution");

const linkUnderLock = async (
	setup: ClientSetup,
	target: string,
): Promise<void> => {
	await using _lock = await takeLock(
		dirname(runtimePathOf(setup.root, firstTaskId)),
	);
	renameSync(executionTableOf(setup), target);
	symlinkSync(target, executionTableOf(setup));
};

const unlinkUnderLock = async (
	setup: ClientSetup,
	target: string,
): Promise<void> => {
	await using _lock = await takeLock(
		dirname(runtimePathOf(setup.root, firstTaskId)),
	);
	rmSync(executionTableOf(setup));
	renameSync(target, executionTableOf(setup));
};

const writeUnreadLock = (lock: string, unread: UnreadLock): void => {
	const owner = join(lock, "owner.json");
	const at = Date.now() - unread.age;
	mkdirSync(lock);
	writeFileSync(owner, JSON.stringify({ token: "unread", pid: 999999, at }));
	chmodSync(owner, unread.ownerMode);
	utimesSync(owner, at / 1000, at / 1000);
	chmodSync(lock, unread.lockMode);
};

const dotNameListIn = (directory: string): string[] =>
	readdirSync(directory).filter((name) => name.startsWith("."));

const onlyTaskIdOf = (root: string): string =>
	readdirSync(join(root, "task")).find((name) => name.startsWith("task_")) ??
	"";

describe("client run stops", { concurrency: clientRunLimit }, () => {
	before(takeBusyClientTurn);
	after(releaseBusyClientTurn);

	test("happy case: a heartbeat marks the execution while the agent works, and the lease leaves the task when it completes", async () => {
		await using sandbox = await sandboxOf([
			helloStep,
			commitStep,
			bashStepOf(
				`touch /output/${agentMarker} && sleep ${heartbeatHoldSecond}`,
			),
			outputStep,
			doneStep,
		]);
		const stopCase = startCase(sandbox, [helloCommand]);
		await waitForMarker(stopCase.setup, agentMarker);
		const runtime = runtimeOf(stopCase.setup.root, firstTaskId);
		const running = executionOf(stopCase.setup, firstTaskId);
		assert.equal(runtime.status, statusByName.executing);
		assert.match(runtime.worker_id ?? "", workerIdPattern);
		assert.equal(runtime.worker_id, textOf(running, "worker_id"));
		const startedAt = numberOf(running, "started_at") ?? 0;
		assert.ok(
			Math.abs((runtime.visible_at ?? 0) - startedAt - leaseLimit) <
				leaseMargin,
			`${runtime.visible_at} ${startedAt}`,
		);
		const result = await stopCase.client.result;
		assert.equal(result.status, 0, result.stderr);
		assert.equal(result.stderr, "");
		assert.equal(outcomeListOf(result)[0]?.outcome, "completed");
		const ended = executionOf(stopCase.setup, firstTaskId);
		const heartbeatAt = numberOf(ended, "heartbeat_at") ?? 0;
		assert.ok(heartbeatAt >= (numberOf(ended, "started_at") ?? 0), ended);
		assert.ok(heartbeatAt <= (numberOf(ended, "ended_at") ?? 0), ended);
		assert.equal(
			runtimeOf(stopCase.setup.root, firstTaskId).status,
			statusByName.completed,
		);
		assertNoLease(stopCase.setup, firstTaskId);
		const validated = await validate(stopCase.setup.root);
		assert.equal(validated.status, 0, validated.stdout);
		assert.deepEqual(await containerListOn(sandbox), []);
	});

	test("edge case: SIGTERM, SIGINT and SIGHUP during the agent each end the execution as stopped by the client, and the client exits with 0", async () => {
		for (const signal of signalList) {
			await using sandbox = await sandboxOf([agentMarkerStep]);
			const stopCase = startCase(sandbox, [helloCommand]);
			await waitForMarker(stopCase.setup, agentMarker);
			stopCase.client.child.kill(signal);
			const result = await assertStopped(stopCase, {
				code: "error.execution.client.stopped",
				limit: stopLimit,
			});
			assert.equal(result.stderr, "", signal);
			const error = errorOf(executionOf(stopCase.setup, firstTaskId));
			assert.equal(error.split("\n")[1], JSON.stringify({ signal }), signal);
			assert.equal(
				runtimeOf(stopCase.setup.root, firstTaskId).status,
				statusByName.blocked,
				signal,
			);
			assert.equal(sessionFileListIn(stopCase.setup).length, 1, signal);
		}
	});

	test("edge case: a signal during the start, before the agent works, leaves no container, no lease and a valid root", async () => {
		for (const delay of startDelayList) {
			await using sandbox = await sandboxOf([agentMarkerStep]);
			const stopCase = startCase(sandbox, [helloCommand]);
			await sleep(delay);
			stopCase.client.child.kill("SIGTERM");
			const result = await stopCase.client.result;
			const validated = await validate(stopCase.setup.root);
			assert.equal(validated.status, 0, `${delay}: ${validated.stdout}`);
			const status = runtimeOf(stopCase.setup.root, firstTaskId).status;
			assert.ok(
				[statusByName.available, statusByName.blocked].includes(status),
				`${delay}: ${status} ${result.stderr}`,
			);
			assertNoLease(stopCase.setup, firstTaskId);
			assert.deepEqual(await containerListOn(sandbox), [], String(delay));
		}
	});

	test("edge case: a signal during a command of the verification ends the execution as stopped by the client, not as an engine that is unavailable", async () => {
		await using sandbox = await sandboxOf(workStepList);
		const stopCase = startCase(sandbox, [verifyCommand]);
		await waitForMarker(stopCase.setup, verifyMarker);
		stopCase.client.child.kill("SIGTERM");
		await assertStopped(stopCase, {
			code: "error.execution.client.stopped",
			limit: stopLimit,
		});
	});

	test("edge case: a pause during the agent or during the verification ends the execution as paused, and the task stays paused", async () => {
		const pauseRunList: PauseRun[] = [
			{
				name: "agent",
				stepList: [agentMarkerStep],
				verification: [helloCommand],
				marker: agentMarker,
			},
			{
				name: "verification",
				stepList: workStepList,
				verification: [verifyCommand],
				marker: verifyMarker,
			},
		];
		for (const pauseRun of pauseRunList) {
			await using sandbox = await sandboxOf(pauseRun.stepList);
			const stopCase = startCase(sandbox, pauseRun.verification);
			await waitForMarker(stopCase.setup, pauseRun.marker);
			const paused = await pauseOf(stopCase.setup.config, firstTaskId);
			assert.equal(paused.status, 0, `${pauseRun.name}: ${paused.stderr}`);
			assert.deepEqual(lineListOf(paused.stdout), [
				JSON.stringify({ task_id: firstTaskId, status: "paused" }),
			]);
			await assertStopped(stopCase, {
				code: "error.execution.task.paused",
				limit: heartbeatStopLimit,
			});
			assert.equal(
				runtimeOf(stopCase.setup.root, firstTaskId).status,
				statusByName.paused,
				pauseRun.name,
			);
		}
	});

	test("edge case: client pause pauses an available task, keeps a paused one with no write, and refuses every other state, an unknown task and a missing argument", async () => {
		using temporary = mkdtempDisposableSync(join(tmpdir(), "kanthord-pause-"));
		const { config, root } = pauseRootOf("available", temporary.path);
		const taskId = onlyTaskIdOf(root);
		const first = await pauseOf(config, taskId);
		assert.equal(first.status, 0, first.stderr);
		assert.deepEqual(lineListOf(first.stdout), [
			JSON.stringify({ task_id: taskId, status: "paused" }),
		]);
		assert.equal(runtimeOf(root, taskId).status, statusByName.paused);
		const path = runtimePathOf(root, taskId);
		const before = statSync(path);
		for (const round of [1, 2]) {
			const again = await pauseOf(config, taskId);
			assert.equal(again.status, 0, `${round}: ${again.stderr}`);
			assert.deepEqual(lineListOf(again.stdout), [
				JSON.stringify({ task_id: taskId, status: "paused" }),
			]);
			const after = statSync(path);
			assert.equal(after.ino, before.ino);
			assert.equal(after.mtimeMs, before.mtimeMs);
		}
		const unknown = await pauseOf(config, unknownTaskId);
		assert.equal(unknown.status, 1);
		assert.equal(unknown.stdout, "");
		assert.deepEqual(lineListOf(unknown.stderr), [
			`error.mission.task.unknown ${JSON.stringify({ task: unknownTaskId })}`,
		]);
		const missing = await runClient(["pause", "--config", config]);
		assert.equal(missing.status, 2);
		assert.match(missing.stderr, /client pause --config <file> <task>/);

		const refusedList = [
			{ example: "available", status: 0 },
			{ example: "blocked", status: undefined },
			{ example: "completed", status: undefined },
		];
		for (const refused of refusedList) {
			using temporary = mkdtempDisposableSync(
				join(tmpdir(), "kanthord-pause-"),
			);
			const { config, root } = pauseRootOf(refused.example, temporary.path);
			const taskId = onlyTaskIdOf(root);
			if (refused.status !== undefined) {
				writeFileSync(
					runtimePathOf(root, taskId),
					`${JSON.stringify({ version: 1, status: refused.status, message: [] })}\n`,
				);
			}
			const text = readFileSync(runtimePathOf(root, taskId), "utf8");
			const result = await pauseOf(config, taskId);
			assert.equal(result.status, 1, refused.example);
			assert.equal(result.stdout, "", refused.example);
			assert.match(
				result.stderr,
				/^error\.task\.move\.unknown \{"from":-?\d,"to":-2,/,
				refused.example,
			);
			assert.equal(
				readFileSync(runtimePathOf(root, taskId), "utf8"),
				text,
				refused.example,
			);
		}
	});

	test("edge case: client pause that cannot read the owner file of its task lock when it gives the lock exits with 1, names the file and the reason, and leaves the lock in place, and a refused pause still reports its refusal", async () => {
		using temporary = mkdtempDisposableSync(join(tmpdir(), "kanthord-pause-"));
		const { config, root } = pauseRootOf("available", temporary.path);
		const taskId = onlyTaskIdOf(root);
		const lock = join(root, "task", taskId, ".lock");
		const owner = join(lock, "owner.json");
		const result = await runClient(["pause", "--config", config, taskId], {
			umask: "0400",
		});
		chmodSync(lock, 0o755);
		chmodSync(owner, 0o644);
		chmodSync(runtimePathOf(root, taskId), 0o644);
		assert.equal(result.status, 1, result.stdout);
		assert.equal(result.stdout, "");
		assert.deepEqual(lineListOf(result.stderr), [
			`${owner}: error.client.directory.invalid ${JSON.stringify({ reason: "EACCES" })}`,
		]);
		assert.equal(
			typeof JSON.parse(readFileSync(owner, "utf8")).token,
			"string",
		);
		assert.equal(runtimeOf(root, taskId).status, statusByName.paused);
		rmSync(lock, { recursive: true, force: true });
		writeFileSync(
			runtimePathOf(root, taskId),
			`${JSON.stringify({ version: 1, status: 0, message: [] })}\n`,
		);
		const refused = await runClient(["pause", "--config", config, taskId], {
			umask: "0400",
		});
		chmodSync(lock, 0o755);
		chmodSync(owner, 0o644);
		assert.equal(refused.status, 1, refused.stdout);
		assert.equal(refused.stdout, "");
		assert.match(
			refused.stderr,
			/^error\.task\.move\.unknown \{"from":0,"to":-2,/,
		);
		assert.equal(lineListOf(refused.stderr).length, 1, refused.stderr);
	});

	test("edge case: client pause on a task whose lock owner file cannot be read, also a lock left under umask 0400, breaks the lock only once the file is older than the stale age, refuses a lock whose owner file it cannot even stat, and never waits forever", async () => {
		for (const unread of unreadLockList) {
			using temporary = mkdtempDisposableSync(
				join(tmpdir(), "kanthord-pause-"),
			);
			const { config, root } = pauseRootOf("available", temporary.path);
			const taskId = onlyTaskIdOf(root);
			const directory = join(root, "task", taskId);
			writeUnreadLock(join(directory, ".lock"), unread);
			const start = Date.now();
			const result = await endOf(
				startClient(["pause", "--config", config, taskId]),
				pauseLimit,
			);
			assert.equal(result.status, 0, `${unread.name}: ${result.stderr}`);
			assert.deepEqual(lineListOf(result.stdout), [
				JSON.stringify({ task_id: taskId, status: "paused" }),
			]);
			assert.ok(Date.now() - start >= unread.wait, unread.name);
			assert.equal(runtimeOf(root, taskId).status, statusByName.paused);
			assert.deepEqual(dotNameListIn(directory), [], unread.name);
		}
		using temporary = mkdtempDisposableSync(join(tmpdir(), "kanthord-pause-"));
		const { config, root } = pauseRootOf("available", temporary.path);
		const taskId = onlyTaskIdOf(root);
		const lock = join(root, "task", taskId, ".lock");
		const owner = join(lock, "owner.json");
		const text = readFileSync(runtimePathOf(root, taskId), "utf8");
		writeUnreadLock(lock, {
			name: "that cannot be searched",
			age: 2 * staleAge,
			wait: 0,
			lockMode: 0o600,
			ownerMode: 0o000,
		});
		try {
			const result = await endOf(
				startClient(["pause", "--config", config, taskId]),
				pauseLimit,
			);
			assert.equal(result.status, 1, result.stdout);
			assert.equal(result.stdout, "");
			assert.deepEqual(lineListOf(result.stderr), [
				`${owner}: error.client.directory.invalid ${JSON.stringify({ reason: "EACCES" })}`,
			]);
		} finally {
			chmodSync(lock, 0o755);
		}
		assert.equal(statSync(owner).isFile(), true);
		assert.equal(readFileSync(runtimePathOf(root, taskId), "utf8"), text);
	});

	test("edge case: client pause and validate refuse a root whose task table or execution directory is a symbolic link or cannot be searched, and nothing behind it changes", async () => {
		const executionPlace = `task/${executingTaskId}/execution`;
		const linkedPlaceList: LinkedPlace[] = [
			{ place: "task", code: "error.directory.task.symbolic_link" },
			{
				place: executionPlace,
				code: "error.directory.execution.symbolic_link",
			},
		];
		for (const linkedPlace of linkedPlaceList) {
			using temporary = mkdtempDisposableSync(
				join(tmpdir(), "kanthord-pause-"),
			);
			const { config, root } = pauseRootOf("several", temporary.path);
			using outside = mkdtempDisposableSync(
				join(tmpdir(), "kanthord-outside-"),
			);
			const target = join(outside.path, "linked");
			renameSync(join(root, linkedPlace.place), target);
			symlinkSync(target, join(root, linkedPlace.place));
			const before = fileTextListIn(outside.path);
			await assertPauseRefused(config, { ...linkedPlace, root });
			assert.deepEqual(fileTextListIn(outside.path), before, linkedPlace.place);
		}
		const unsearchablePlaceList: LinkedPlace[] = [
			{ place: "task", code: "error.directory.record.unreadable" },
			{ place: executionPlace, code: "error.directory.record.unreadable" },
		];
		for (const unsearchablePlace of unsearchablePlaceList) {
			using temporary = mkdtempDisposableSync(
				join(tmpdir(), "kanthord-pause-"),
			);
			const { config, root } = pauseRootOf("several", temporary.path);
			const before = fileTextListIn(root);
			const path = join(root, unsearchablePlace.place);
			using searchable = new DisposableStack();
			chmodSync(path, 0o400);
			searchable.defer(() => chmodSync(path, 0o755));
			await assertPauseRefused(config, { ...unsearchablePlace, root });
			searchable.dispose();
			assert.deepEqual(fileTextListIn(root), before, unsearchablePlace.place);
		}
	});

	test("edge case: a broken record of another task stops neither the execution of a task nor client pause of a third one, and validate and the next acquire still refuse the root", async () => {
		await using sandbox = await sandboxOf([
			helloStep,
			commitStep,
			bashStepOf(`touch /output/${agentMarker} && sleep 8`),
			outputStep,
			doneStep,
		]);
		const stopCase = startCase(sandbox, [helloCommand]);
		await waitForMarker(stopCase.setup, agentMarker);
		const brokenFileList = writeBrokenTask(stopCase.setup.root);
		writeTaskOf(stopCase.setup, {
			id: secondTaskId,
			verification: [helloCommand],
		});
		const paused = await pauseOf(stopCase.setup.config, secondTaskId);
		assert.equal(paused.status, 0, paused.stderr);
		assert.deepEqual(lineListOf(paused.stdout), [
			JSON.stringify({ task_id: secondTaskId, status: "paused" }),
		]);
		const result = await stopCase.client.result;
		assert.equal(result.status, 1, result.stderr);
		assert.deepEqual(
			outcomeListOf(result).map((line) => [line.task_id, line.outcome]),
			[[firstTaskId, "completed"]],
		);
		for (const file of brokenFileList) {
			assert.ok(result.stderr.includes(file), `${file}: ${result.stderr}`);
		}
		assert.equal(
			runtimeOf(stopCase.setup.root, firstTaskId).status,
			statusByName.completed,
		);
		assertNoLease(stopCase.setup, firstTaskId);
		assert.equal(
			runtimeOf(stopCase.setup.root, secondTaskId).status,
			statusByName.paused,
		);
		const validated = await validate(stopCase.setup.root);
		assert.equal(validated.status, 1, validated.stderr);
		assert.deepEqual(
			lineListOf(validated.stderr).map((line) => line.split(": ")[0]),
			brokenFileList,
		);
		assert.deepEqual(await containerListOn(sandbox), []);
	});

	test("edge case: a deadline that passed ends the execution by the limit of time at the next heartbeat", async () => {
		await using sandbox = await sandboxOf([agentMarkerStep]);
		const stopCase = startCase(sandbox, [helloCommand]);
		await waitForMarker(stopCase.setup, agentMarker);
		const runtimePath = runtimePathOf(stopCase.setup.root, firstTaskId);
		await editUnderLock(dirname(runtimePath), [
			{
				path: runtimePath,
				edit: (text) =>
					JSON.stringify({
						...JSON.parse(text),
						visible_at: Date.now() - 1000,
					}),
			},
		]);
		await assertStopped(stopCase, {
			code: "error.execution.limit.time",
			limit: heartbeatStopLimit,
		});
		assert.equal(
			runtimeOf(stopCase.setup.root, firstTaskId).status,
			statusByName.blocked,
		);
	});

	test("edge case: an execution with no heartbeat for the grace is lost at the next heartbeat", async () => {
		await using sandbox = await sandboxOf([agentMarkerStep]);
		const stopCase = startCase(sandbox, [helloCommand]);
		await waitForMarker(stopCase.setup, agentMarker);
		const executionPath = runningExecutionPathOf(stopCase.setup);
		const past = Date.now() - graceLimit - 1000;
		await editUnderLock(
			dirname(runtimePathOf(stopCase.setup.root, firstTaskId)),
			[
				{
					path: executionPath,
					edit: (text) => backdate(text, past),
				},
			],
		);
		await assertStopped(stopCase, {
			code: "error.execution.heartbeat.lost",
			limit: heartbeatStopLimit,
		});
		assert.equal(
			runtimeOf(stopCase.setup.root, firstTaskId).status,
			statusByName.blocked,
		);
	});

	test("edge case: a heartbeat refuses an execution directory that became a symbolic link and writes nothing behind it, and the execution goes on when the directory comes back", async () => {
		await using sandbox = await sandboxOf([agentMarkerStep]);
		const stopCase = startCase(sandbox, [helloCommand]);
		await waitForMarker(stopCase.setup, agentMarker);
		const outside = mkdtempSync(join(tmpdir(), "kanthord-outside-"));
		try {
			const target = join(outside, "linked");
			await linkUnderLock(stopCase.setup, target);
			const before = fileTextListIn(outside);
			await sleep(heartbeatPeriod + heartbeatMargin);
			assert.deepEqual(fileTextListIn(outside), before);
			await unlinkUnderLock(stopCase.setup, target);
			stopCase.client.child.kill("SIGTERM");
			await assertStopped(stopCase, {
				code: "error.execution.client.stopped",
				limit: stopLimit,
			});
		} finally {
			rmSync(outside, { recursive: true, force: true });
		}
	});

	test("edge case: a client that starts again after a SIGKILL removes the container that it left, ends its execution as lost, and takes the next task", async () => {
		await using sandbox = await sandboxOf([agentMarkerStep, ...workStepList]);
		const stopCase = startCase(sandbox, [helloCommand]);
		writeTaskOf(stopCase.setup, {
			id: secondTaskId,
			verification: [helloCommand],
		});
		await waitForMarker(stopCase.setup, agentMarker);
		stopCase.client.child.kill("SIGKILL");
		await stopCase.client.result;
		await sleep(1000);
		assert.equal((await containerListOn(sandbox)).length, 1);
		expireClientLock(stopCase.setup);
		const second = await startRun(stopCase.setup).result;
		assert.equal(second.status, 0, second.stderr);
		assert.equal(second.stderr, "");
		const lineList = outcomeListOf(second);
		assert.deepEqual(
			lineList.map((line) => [line.task_id, line.outcome]),
			[
				[firstTaskId, "blocked"],
				[secondTaskId, "completed"],
			],
		);
		const error = errorOf(executionOf(stopCase.setup, firstTaskId));
		assert.equal(error.split("\n")[0], "error.execution.heartbeat.lost");
		assert.equal(
			runtimeOf(stopCase.setup.root, firstTaskId).status,
			statusByName.blocked,
		);
		assertNoLease(stopCase.setup, firstTaskId);
		assertNoLease(stopCase.setup, secondTaskId);
		const validated = await validate(stopCase.setup.root);
		assert.equal(validated.status, 0, validated.stdout);
		assert.deepEqual(await containerListOn(sandbox), []);
	});

	test("edge case: a client that starts again after it closed a completed execution but before it released the task moves the task to completed, and writes no execution after it", async () => {
		await using sandbox = await sandboxOf(workStepList);
		const stopCase = startCase(sandbox, [helloCommand]);
		const first = await stopCase.client.result;
		assert.equal(first.status, 0, first.stderr);
		const completed = executionOf(stopCase.setup, firstTaskId);
		const runtimePath = runtimePathOf(stopCase.setup.root, firstTaskId);
		for (const status of [statusByName.executing, statusByName.paused]) {
			await editUnderLock(dirname(runtimePath), [
				{
					path: runtimePath,
					edit: () =>
						JSON.stringify({
							version: 1,
							status,
							worker_id: textOf(completed, "worker_id"),
							visible_at: Date.now() + leaseLimit,
							message: [],
						}),
				},
			]);
			const again = await startRun(stopCase.setup).result;
			assert.equal(again.status, 0, `${status}: ${again.stderr}`);
			assert.deepEqual(outcomeListOf(again), [], String(status));
			assert.equal(
				runtimeOf(stopCase.setup.root, firstTaskId).status,
				statusByName.completed,
				String(status),
			);
			assertNoLease(stopCase.setup, firstTaskId);
			assert.deepEqual(
				recordListOf(stopCase.setup.root, "execution"),
				[completed],
				String(status),
			);
			const validated = await validate(stopCase.setup.root);
			assert.equal(validated.status, 0, `${status}: ${validated.stdout}`);
		}
	});
});
