import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import {
	chmodSync,
	existsSync,
	mkdirSync,
	mkdtempDisposableSync,
	readFileSync,
	renameSync,
	rmSync,
	statSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { before, describe, test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import {
	type AgentProcess,
	buildImage,
	completeLineListOf,
	containerListOn,
	endOf,
	type HeldSandbox,
	holdCommandOf,
	keepFailedSandbox,
	podman,
	type Run,
	releaseHold,
	runClient,
	SandboxLease,
	type Script,
	type Step,
	sandboxOf,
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
	fileBindingOf,
	helloStep,
	lineListOf,
	numberOf,
	outcomeListOf,
	outputStep,
	recordListOf,
	runtimeOf,
	runtimePathOf,
	setupOf,
	shortTiming,
	type Timing,
	textOf,
	validate,
	waitForMarker,
	waitForMarkerList,
	writeTask,
} from "./support/client.ts";
import { ProcessLimit } from "./support/limit.ts";

interface Owner {
	token: string;
	pid: number;
	visible_at: number;
}

interface FileCase {
	name: string;
	file: string;
	text: string | undefined;
	detail: Record<string, unknown>;
}

interface NotRunningParams {
	ownerList: Owner[];
	live: number;
}

interface DetachedParams {
	caller: AgentProcess;
	pid: number;
}

interface StopLimitCase {
	name: string;
	timing: Timing | undefined;
	limit: number;
}

interface StopEnd {
	stopLimitCase: StopLimitCase;
	result: Run;
	pid: number;
	elapsed: number;
	endedAt: number;
	isAlive: boolean;
}

interface Place {
	directory: string;
	config: string;
	root: string;
	client: string;
}

const containerTestLimit = 1;
const containerLimit = new ProcessLimit(containerTestLimit);
const firstTaskId = "task_01M97XEYRA9D1B7D0JV2Y94561";
const secondTaskId = "task_01M97XEYRA9D1B7D0JV2Y94562";
const agentMarker = "agent-marker";
const agentMarkerStep = bashStepOf(holdCommandOf(`/output/${agentMarker}`));
const helloCommand = "test -f hello.txt";
const millisecondPerSecond = 1000;
const acquirePeriod =
	(shortTiming.acquire_period_second ?? 0) * millisecondPerSecond;
const renewTiming: Timing = { ...shortTiming, lock_renew_second: 2 };
const windowTiming: Timing = {
	...shortTiming,
	lock_renew_second: 10,
	lock_window_second: 50,
};
const lockWindow =
	(windowTiming.lock_window_second ?? 0) * millisecondPerSecond;
const renewPeriod =
	(windowTiming.lock_renew_second ?? 0) * millisecondPerSecond;
const farWindow = 3_600_000;
const defaultLockWindow = 60_000;
const defaultRenewPeriod = 10_000;
const defaultStopLimit = 60_000;
const shortStopLimit = 3_000;
const renewMargin = 1_000;
const keptRenewCount = lockWindow / renewPeriod - 2;
const lowestTiming: Timing = {
	heartbeat_period_second: 1,
	acquire_period_second: 1,
	lock_renew_second: 1,
	lock_window_second: 3,
	stop_limit_second: 1,
};
const highestTiming: Timing = {
	heartbeat_period_second: 20,
	acquire_period_second: 3600,
	lock_renew_second: 1200,
	lock_window_second: 3600,
	stop_limit_second: 3600,
};
const noneNetworkReason = `error.container.network.unknown ${JSON.stringify({ network: "kanthord-none" })}`;
const otherPid = 4242;
const notRunning = JSON.stringify({ status: "not_running" });
const statusByName = {
	blocked: -1,
	pending: 0,
	executing: 2,
	completed: 3,
};

const workStepList: Step[] = [helloStep, commitStep, outputStep, doneStep];

const lockOf = (client: string): string => join(client, ".lock");

const ownerFileOf = (client: string): string =>
	join(lockOf(client), "owner.json");

const ownerOf = (client: string): Owner | undefined => {
	try {
		return JSON.parse(readFileSync(ownerFileOf(client), "utf8"));
	} catch {
		return undefined;
	}
};

const writeOwner = (client: string, owner: Owner): void => {
	mkdirSync(lockOf(client), { recursive: true });
	const draft = join(lockOf(client), "owner.json.test");
	writeFileSync(draft, JSON.stringify(owner));
	renameSync(draft, ownerFileOf(client));
};

const isAlive = (pid: number): boolean => {
	try {
		process.kill(pid, 0);
		return true;
	} catch {
		return false;
	}
};

const startServe = (setup: ClientSetup): AgentProcess =>
	startClient(["serve", "--config", setup.config]);

const stopOf = (config: string): Promise<Run> =>
	runClient(["stop", "--config", config]);

const waitForHolder = async (
	client: string,
	serve: AgentProcess,
): Promise<void> => {
	const wait = new Wait({ source: serve });
	while (!(ownerOf(client)?.pid === serve.child.pid)) {
		await wait.next();
	}
};

const waitForOutcome = async (
	serve: AgentProcess,
	count: number,
): Promise<void> => {
	const wait = new Wait({ source: serve });
	while (!(completeLineListOf(serve.output.stdout).length >= count)) {
		await wait.next();
	}
};

const waitForLine = async (agentProcess: AgentProcess): Promise<void> => {
	const wait = new Wait({ source: agentProcess });
	while (!agentProcess.output.stdout.endsWith("\n")) {
		await wait.next();
	}
};

const waitForStdout = async (
	agentProcess: AgentProcess,
	text: string,
): Promise<void> => {
	const wait = new Wait({ source: agentProcess });
	while (!agentProcess.output.stdout.includes(text)) {
		await wait.next();
	}
};

const waitForStderr = async (
	agentProcess: AgentProcess,
	text: string,
): Promise<void> => {
	const wait = new Wait({ source: agentProcess });
	while (!agentProcess.output.stderr.includes(text)) {
		await wait.next();
	}
};

const waitForRenewal = async (
	client: string,
	held: Owner | undefined,
	params: WaitParams,
): Promise<void> => {
	const wait = new Wait(params);
	while (!((ownerOf(client)?.visible_at ?? 0) > (held?.visible_at ?? 0))) {
		await wait.next();
	}
};

const writeFirstTask = (setup: ClientSetup): void =>
	writeTask(setup.root, {
		id: firstTaskId,
		binding: fileBindingOf(setup),
		verification: [helloCommand],
	});

const executionOf = (setup: ClientSetup, taskId: string): string => {
	const record = recordListOf(setup.root, "execution").find((item) =>
		item.includes(`\ntask_id: ${taskId}\n`),
	);
	assert.ok(record, `no execution of ${taskId}`);
	return record;
};

const assertStoppedBy = async (
	setup: ClientSetup,
	serve: AgentProcess,
): Promise<Run> => {
	const stopped = await stopOf(setup.config);
	assert.equal(stopped.status, 0, stopped.stderr);
	assert.deepEqual(lineListOf(stopped.stdout), [
		JSON.stringify({ pid: serve.child.pid, status: "stopped" }),
	]);
	const result = await endOf(serve);
	assert.equal(result.status, 0, result.stderr);
	assert.equal(existsSync(lockOf(setup.client)), false);
	return result;
};

const placeOf = (directory: string, timing?: Timing): Place => {
	const place = {
		directory,
		config: join(directory, "client.json"),
		root: join(directory, "root"),
		client: join(directory, "client"),
	};
	mkdirSync(place.root);
	writeFileSync(
		place.config,
		configOf({ network: "kanthord-none", fake: "kanthord-none", timing }),
	);
	return place;
};

const startSleeper = async (isDeaf: boolean): Promise<AgentProcess> => {
	const child = spawn(process.execPath, [
		"-e",
		`${isDeaf ? 'process.on("SIGTERM", () => process.stdout.write("term\\n"));' : ""} setInterval(() => undefined, 1000); process.stdout.write("ready\\n");`,
	]);
	const output = { stdout: "", stderr: "" };
	child.stdout.setEncoding("utf8");
	child.stdout.on("data", (chunk: string) => {
		output.stdout += chunk;
	});
	const result = new Promise<Run>((settle) => {
		child.on("close", (status) => settle({ status, stdout: "", stderr: "" }));
	});
	const wait = new Wait();
	while (!output.stdout.includes("ready")) {
		await wait.next();
	}
	return { child, result, output };
};

const stopEndOf = async (
	directory: string,
	stopLimitCase: StopLimitCase,
): Promise<StopEnd> => {
	const caseDirectory = join(directory, stopLimitCase.name);
	mkdirSync(caseDirectory);
	const place = placeOf(caseDirectory, stopLimitCase.timing);
	const sleeper = await startSleeper(true);
	const pid = sleeper.child.pid ?? 0;
	try {
		writeOwner(place.client, {
			token: "deaf",
			pid,
			visible_at: Date.now() + 3 * defaultLockWindow,
		});
		const startedAt = Date.now();
		const stop = startClient(["stop", "--config", place.config]);
		await waitForStdout(sleeper, "term");
		setOwnerReadable(place.client, false);
		const result = await stop.result;
		const endedAt = Date.now();
		setOwnerReadable(place.client, true);
		return {
			stopLimitCase,
			result,
			pid,
			elapsed: endedAt - startedAt,
			endedAt,
			isAlive: isAlive(pid),
		};
	} finally {
		sleeper.child.kill("SIGKILL");
	}
};

const deadPidOf = async (): Promise<number> => {
	const child = spawn(process.execPath, ["-e", ""]);
	await new Promise((settle) => child.on("close", settle));
	return child.pid ?? 0;
};

const makeFile = (fileCase: FileCase): void => {
	if (fileCase.text === undefined) {
		mkdirSync(fileCase.file, { recursive: true });
		return;
	}
	mkdirSync(dirname(fileCase.file), { recursive: true });
	writeFileSync(fileCase.file, fileCase.text);
};

const killLeft = (pid: number): void => {
	if (pid > 0 && isAlive(pid)) {
		process.kill(pid, "SIGKILL");
	}
};

const killGroup = (caller: AgentProcess): void => {
	try {
		process.kill(-(caller.child.pid ?? 0), "SIGKILL");
	} catch {
		return;
	}
};

const writePendingTask = (setup: ClientSetup): void => {
	writeTask(setup.root, {
		id: secondTaskId,
		binding: fileBindingOf(setup),
		verification: [helloCommand],
	});
	writeFileSync(
		runtimePathOf(setup.root, secondTaskId),
		`${JSON.stringify({ version: 1, status: statusByName.pending, message: [] })}\n`,
	);
};

const assertDetached = async (
	setup: ClientSetup,
	params: DetachedParams,
): Promise<void> => {
	const { caller, pid } = params;
	assert.ok(pid > 0, caller.output.stderr);
	assert.deepEqual(lineListOf(caller.output.stdout), [JSON.stringify({ pid })]);
	assert.equal(ownerOf(setup.client)?.pid, pid);
	process.kill(-(caller.child.pid ?? 0), "SIGTERM");
	await caller.result;
	await sleep(1000);
	assert.equal(isAlive(pid), true);
	writeFirstTask(setup);
	const lineFile = join(setup.client, "serve", "line.jsonl");
	const lineWait = new Wait();
	while (
		!(
			existsSync(lineFile) &&
			completeLineListOf(readFileSync(lineFile, "utf8")).length > 0
		)
	) {
		await lineWait.next();
	}
	const [line] = completeLineListOf(readFileSync(lineFile, "utf8")).map(
		(text) => JSON.parse(text),
	);
	assert.equal(line?.task_id, firstTaskId);
	assert.equal(line?.outcome, "completed");
	const second = await runClient([
		"serve",
		"--config",
		setup.config,
		"--detach",
	]);
	assert.equal(second.status, 1, second.stderr);
	assert.equal(second.stdout, "");
	const [errorLine, ...rest] = lineListOf(second.stderr);
	assert.deepEqual(rest, []);
	assert.ok(
		errorLine?.startsWith(
			`error.client.directory.busy {"pid":${pid},"visible_at":`,
		),
		errorLine,
	);
	const stopped = await stopOf(setup.config);
	assert.equal(stopped.status, 0, stopped.stderr);
	assert.deepEqual(lineListOf(stopped.stdout), [
		JSON.stringify({ pid, status: "stopped" }),
	]);
	const endWait = new Wait();
	while (isAlive(pid)) {
		await endWait.next();
	}
	assert.equal(existsSync(lockOf(setup.client)), false);
};

const assertNotRunning = async (
	place: Place,
	params: NotRunningParams,
): Promise<void> => {
	for (const owner of params.ownerList) {
		writeOwner(place.client, owner);
		const result = await stopOf(place.config);
		assert.equal(result.status, 0, `${owner.token}: ${result.stderr}`);
		assert.deepEqual(lineListOf(result.stdout), [notRunning]);
		assert.equal(result.stderr, "", owner.token);
		assert.equal(isAlive(params.live), true, owner.token);
		assert.deepEqual(ownerOf(place.client), owner);
	}
};

const setOwnerReadable = (client: string, isReadable: boolean): void =>
	chmodSync(ownerFileOf(client), isReadable ? 0o644 : 0o000);

const setLockWritable = (client: string): void => {
	if (!existsSync(lockOf(client))) {
		return;
	}
	chmodSync(lockOf(client), 0o755);
};

const invalidLineOf = (file: string, detail: Record<string, unknown>): string =>
	`${file}: error.client.directory.invalid ${JSON.stringify(detail)}`;

const takeSerialSandbox = async (script: Script): Promise<HeldSandbox> => {
	await using stack = new AsyncDisposableStack();
	stack.use(await containerLimit.take());
	const sandbox = stack.use(await sandboxOf(script));
	return new SandboxLease(sandbox, stack.move());
};

describe("client serve", { concurrency: true }, () => {
	before(buildImage);
	keepFailedSandbox();

	test("happy case: client serve stays on a root with no available task, takes a task written later at one of its next acquires, and client stop ends it with 0", async () => {
		await using sandbox = await takeSerialSandbox(workStepList);
		const setup = setupOf(sandbox, shortTiming);
		writePendingTask(setup);
		const serve = startServe(setup);
		await waitForHolder(setup.client, serve);
		await sleep(1000);
		assert.equal(serve.child.exitCode, null, serve.output.stderr);
		const writtenAt = Date.now();
		writeFirstTask(setup);
		await waitForOutcome(serve, 1);
		const [line] = outcomeListOf({ ...serve.output, status: null });
		assert.equal(line?.task_id, firstTaskId);
		assert.equal(line?.outcome, "completed");
		const execution = executionOf(setup, firstTaskId);
		assert.ok((numberOf(execution, "started_at") ?? 0) >= writtenAt, execution);
		const result = await assertStoppedBy(setup, serve);
		assert.equal(result.stderr, "");
		assert.equal(
			runtimeOf(setup.root, firstTaskId).status,
			statusByName.completed,
		);
		assert.equal(
			runtimeOf(setup.root, secondTaskId).status,
			statusByName.pending,
		);
		assert.deepEqual(await containerListOn(sandbox), []);
		const validated = await validate(setup.root);
		assert.equal(validated.status, 0, validated.stdout);
	});

	test("edge case: client run and client serve on a directory that a serve holds are refused as busy, and leave its execution, its container and worker.json as they were", async () => {
		await using sandbox = await takeSerialSandbox([agentMarkerStep]);
		const setup = setupOf(sandbox, shortTiming);
		writeFirstTask(setup);
		const serve = startServe(setup);
		await waitForMarker(setup, agentMarker, { source: serve });
		const workerFile = join(setup.client, "worker.json");
		const workerText = readFileSync(workerFile, "utf8");
		const busyPrefix = `error.client.directory.busy {"pid":${serve.child.pid},"visible_at":`;
		for (const command of ["run", "serve"]) {
			const refused = await runClient([command, "--config", setup.config]);
			assert.equal(refused.status, 1, command);
			assert.equal(refused.stdout, "", command);
			const [errorLine, ...rest] = lineListOf(refused.stderr);
			assert.deepEqual(rest, [], command);
			assert.ok(errorLine?.startsWith(busyPrefix), errorLine);
			assert.ok(
				Number(errorLine?.slice(busyPrefix.length, -1)) > Date.now(),
				errorLine,
			);
		}
		assert.equal(readFileSync(workerFile, "utf8"), workerText);
		assert.equal((await containerListOn(sandbox)).length, 1);
		assert.equal(
			runtimeOf(setup.root, firstTaskId).status,
			statusByName.executing,
		);
		assert.equal(
			executionOf(setup, firstTaskId).includes("\nended_at: "),
			false,
		);
		await assertStoppedBy(setup, serve);
		assert.equal(
			errorOf(executionOf(setup, firstTaskId)).split("\n")[0],
			"error.execution.client.stopped",
		);
		assert.deepEqual(await containerListOn(sandbox), []);
	});

	test("edge case: a lock that a dead process left is refused before its window passes, and taken after it, and the cleanup ends the execution that it left", async () => {
		await using sandbox = await takeSerialSandbox([agentMarkerStep]);
		const setup = setupOf(sandbox, shortTiming);
		writeFirstTask(setup);
		const serve = startServe(setup);
		await waitForMarker(setup, agentMarker, { source: serve });
		serve.child.kill("SIGKILL");
		await serve.result;
		const dead = ownerOf(setup.client);
		assert.ok(dead);
		assert.equal(dead.pid, serve.child.pid);
		const left = { ...dead, visible_at: Date.now() + farWindow };
		writeOwner(setup.client, left);
		const refused = await runClient(["run", "--config", setup.config]);
		assert.equal(refused.status, 1, refused.stderr);
		assert.deepEqual(lineListOf(refused.stderr), [
			`error.client.directory.busy ${JSON.stringify({ pid: left.pid, visible_at: left.visible_at })}`,
		]);
		assert.equal((await containerListOn(sandbox)).length, 1);
		writeOwner(setup.client, { ...left, visible_at: Date.now() - 1000 });
		const taken = await runClient(["run", "--config", setup.config]);
		assert.equal(taken.status, 0, taken.stderr);
		assert.equal(taken.stderr, "");
		assert.deepEqual(
			outcomeListOf(taken).map((line) => [line.task_id, line.outcome]),
			[[firstTaskId, "blocked"]],
		);
		assert.equal(
			errorOf(executionOf(setup, firstTaskId)).split("\n")[0],
			"error.execution.heartbeat.lost",
		);
		assert.equal(existsSync(lockOf(setup.client)), false);
		assert.deepEqual(await containerListOn(sandbox), []);
		const validated = await validate(setup.root);
		assert.equal(validated.status, 0, validated.stdout);
	});

	test("edge case: client run that breaks a stale lock which is a symbolic link removes only the link, and leaves the mode and the files of its target as they were", async () => {
		using temporary = mkdtempDisposableSync(join(tmpdir(), "kanthord-serve-"));
		const place = placeOf(temporary.path);
		const target = join(place.directory, "target");
		const owner = { token: "linked", pid: 999999, visible_at: 1 };
		mkdirSync(target);
		chmodSync(target, 0o755);
		writeFileSync(join(target, "owner.json"), JSON.stringify(owner));
		mkdirSync(place.client);
		symlinkSync(target, lockOf(place.client));
		const result = await runClient(["run", "--config", place.config]);
		assert.deepEqual(lineListOf(result.stderr), [
			"task: error.directory.task.missing",
		]);
		assert.equal(statSync(target).mode & 0o777, 0o755);
		assert.deepEqual(
			JSON.parse(readFileSync(join(target, "owner.json"), "utf8")),
			owner,
		);
		assert.equal(existsSync(lockOf(place.client)), false);
	});

	test("edge case: client stop with no lock, a stale lock, or a lock whose pid does not run prints not_running, exits with 0 and sends no signal", async () => {
		using temporary = mkdtempDisposableSync(join(tmpdir(), "kanthord-serve-"));
		const place = placeOf(temporary.path);
		const sleeper = await startSleeper(false);
		try {
			const missing = await stopOf(place.config);
			assert.equal(missing.status, 0, missing.stderr);
			assert.deepEqual(lineListOf(missing.stdout), [notRunning]);
			assert.equal(missing.stderr, "");
			const live = sleeper.child.pid ?? 0;
			await assertNotRunning(place, {
				ownerList: [
					{ token: "stale", pid: live, visible_at: Date.now() - 1000 },
					{
						token: "dead",
						pid: await deadPidOf(),
						visible_at: Date.now() + farWindow,
					},
				],
				live,
			});
		} finally {
			sleeper.child.kill("SIGKILL");
		}
	});

	test("edge case: client serve --detach outlives the process group of its caller, writes its lines to its file, refuses a second detach as busy, and client stop ends it", async () => {
		await using sandbox = await takeSerialSandbox(workStepList);
		const setup = setupOf(sandbox, shortTiming);
		writePendingTask(setup);
		const caller = startClient(
			["serve", "--config", setup.config, "--detach"],
			{ isGroup: true },
		);
		const detached = { pid: 0 };
		try {
			await waitForLine(caller);
			detached.pid = Number(JSON.parse(caller.output.stdout).pid);
			await assertDetached(setup, { caller, pid: detached.pid });
		} finally {
			killGroup(caller);
			killLeft(detached.pid);
		}
	});

	test("edge case: a holder that finds another token in its lock stops its execution as lock_lost and exits with 1", async () => {
		await using sandbox = await takeSerialSandbox([agentMarkerStep]);
		const setup = setupOf(sandbox, renewTiming);
		writeFirstTask(setup);
		const serve = startServe(setup);
		await waitForMarker(setup, agentMarker, { source: serve });
		const other = {
			token: "other",
			pid: otherPid,
			visible_at: Date.now() + farWindow,
		};
		writeOwner(setup.client, other);
		const result = await endOf(serve);
		assert.equal(result.status, 1, result.stderr);
		assert.deepEqual(
			outcomeListOf(result).map((line) => [line.task_id, line.outcome]),
			[[firstTaskId, "blocked"]],
		);
		assert.deepEqual(lineListOf(result.stderr), [
			`error.execution.client.lock_lost ${JSON.stringify({ pid: otherPid })}`,
		]);
		assert.equal(
			errorOf(executionOf(setup, firstTaskId)),
			`error.execution.client.lock_lost\n${JSON.stringify({ pid: otherPid })}`,
		);
		assert.equal(
			runtimeOf(setup.root, firstTaskId).status,
			statusByName.blocked,
		);
		assert.deepEqual(ownerOf(setup.client), other);
		assert.deepEqual(await containerListOn(sandbox), []);
	});

	test("edge case: a holder that cannot read its lock during a renewal keeps the lock, renews it once it reads it again, and stops as lock_lost only when its window is about to end", async () => {
		using temporary = mkdtempDisposableSync(join(tmpdir(), "kanthord-serve-"));
		const place = placeOf(temporary.path, windowTiming);
		writeTask(place.root, {
			id: firstTaskId,
			binding: "file:///kanthord-none/remote.git#main",
			verification: [],
		});
		const serve = startClient(["serve", "--config", place.config]);
		try {
			await waitForHolder(place.client, serve);
			const held = ownerOf(place.client);
			setOwnerReadable(place.client, false);
			await sleep(renewPeriod + renewMargin);
			setOwnerReadable(place.client, true);
			assert.equal(serve.child.exitCode, null, serve.output.stderr);
			assert.deepEqual(ownerOf(place.client), held);
			await waitForRenewal(place.client, held, { source: serve });
			const renewed = ownerOf(place.client);
			assert.equal(renewed?.token, held?.token);
			setOwnerReadable(place.client, false);
			const unreadableAt = Date.now();
			const result = await endOf(serve);
			const stoppedAt = Date.now();
			setOwnerReadable(place.client, true);
			assert.ok(
				stoppedAt - unreadableAt >= keptRenewCount * renewPeriod,
				result.stderr,
			);
			assert.ok(stoppedAt < (renewed?.visible_at ?? 0), result.stderr);
			assert.equal(result.status, 1, result.stderr);
			assert.deepEqual(lineListOf(result.stderr), [
				noneNetworkReason,
				"error.execution.client.lock_lost",
			]);
			assert.equal(ownerOf(place.client)?.token, held?.token);
		} finally {
			serve.child.kill("SIGKILL");
		}
	});

	test("edge case: a holder that reads its lock but cannot renew it stops as lock_lost with no pid before its window ends", async () => {
		using temporary = mkdtempDisposableSync(join(tmpdir(), "kanthord-serve-"));
		const place = placeOf(temporary.path, windowTiming);
		writeTask(place.root, {
			id: firstTaskId,
			binding: "file:///kanthord-none/remote.git#main",
			verification: [],
		});
		const serve = startClient(["serve", "--config", place.config]);
		try {
			await waitForHolder(place.client, serve);
			const held = ownerOf(place.client);
			chmodSync(lockOf(place.client), 0o555);
			const fixedAt = Date.now();
			const result = await endOf(serve);
			const stoppedAt = Date.now();
			assert.ok(
				stoppedAt - fixedAt >= keptRenewCount * renewPeriod,
				result.stderr,
			);
			assert.ok(stoppedAt < (held?.visible_at ?? 0), result.stderr);
			assert.equal(result.status, 1, result.stderr);
			assert.deepEqual(lineListOf(result.stderr), [
				noneNetworkReason,
				"error.execution.client.lock_lost",
			]);
			assert.deepEqual(ownerOf(place.client), held);
		} finally {
			serve.child.kill("SIGKILL");
			setLockWritable(place.client);
		}
	});

	test("edge case: a worker that is not ready prints its reason once, waits, and takes the task once its network exists", async () => {
		await using sandbox = await takeSerialSandbox(workStepList);
		const network = `${sandbox.network}-late`;
		const setup = setupOf(sandbox, shortTiming);
		writeFileSync(
			setup.config,
			configOf({ network, fake: sandbox.fake, timing: shortTiming }),
		);
		writeFirstTask(setup);
		const serve = startServe(setup);
		const reason = `error.container.network.unknown ${JSON.stringify({ network })}`;
		try {
			await waitForStderr(serve, reason);
			await sleep(acquirePeriod + 2000);
			assert.deepEqual(lineListOf(serve.output.stderr), [reason]);
			assert.equal(serve.output.stdout, "");
			await podman(["network", "create", "--internal", network]);
			await podman(["network", "connect", network, sandbox.fake]);
			await waitForOutcome(serve, 1);
			assert.equal(
				outcomeListOf({ ...serve.output, status: null })[0]?.outcome,
				"completed",
			);
			const result = await assertStoppedBy(setup, serve);
			assert.deepEqual(lineListOf(result.stderr), [reason]);
		} finally {
			serve.child.kill("SIGKILL");
			await podman(["network", "rm", "--force", network]);
		}
	});

	test("edge case: a worker.json or a lock owner.json that is no JSON, breaks its form or is a directory is refused with the place, with exit 1 and no stack trace", async () => {
		using temporary = mkdtempDisposableSync(join(tmpdir(), "kanthord-serve-"));
		const place = placeOf(temporary.path);
		const workerFile = join(place.client, "worker.json");
		const ownerFile = ownerFileOf(place.client);
		const workerCaseList: FileCase[] = [
			{
				name: "worker.json no JSON",
				file: workerFile,
				text: '{\n\t"version": 1,\n\t"worker": [tru]\n}\n',
				detail: { line: 3, column: 16 },
			},
			{
				name: "worker.json form",
				file: workerFile,
				text: JSON.stringify({ version: 1, worker: ["worker_x"] }),
				detail: { path: ["worker", "0"] },
			},
			{
				name: "worker.json directory",
				file: workerFile,
				text: undefined,
				detail: { reason: "EISDIR" },
			},
		];
		const ownerCaseList: FileCase[] = [
			{
				name: "owner.json no JSON",
				file: ownerFile,
				text: '{"token":"a","pid":1,',
				detail: { line: 1, column: 22 },
			},
			{
				name: "owner.json form",
				file: ownerFile,
				text: JSON.stringify({ token: "a", pid: "1", visible_at: 1 }),
				detail: { path: ["pid"] },
			},
			{
				name: "owner.json directory",
				file: ownerFile,
				text: undefined,
				detail: { reason: "EISDIR" },
			},
		];
		const runList = [
			...workerCaseList.flatMap((fileCase) =>
				["run", "serve"].map((command) => ({ fileCase, command })),
			),
			...ownerCaseList.flatMap((fileCase) =>
				["run", "serve", "stop"].map((command) => ({ fileCase, command })),
			),
		];
		for (const item of runList) {
			const name = `${item.command}: ${item.fileCase.name}`;
			rmSync(place.client, { recursive: true, force: true });
			mkdirSync(place.client);
			makeFile(item.fileCase);
			const result = await endOf(
				startClient([item.command, "--config", place.config]),
			);
			assert.equal(result.status, 1, `${name}: ${result.stderr}`);
			assert.equal(result.stdout, "", name);
			assert.deepEqual(
				lineListOf(result.stderr),
				[invalidLineOf(item.fileCase.file, item.fileCase.detail)],
				name,
			);
			assert.equal(
				existsSync(lockOf(place.client)),
				item.fileCase.file === ownerFile,
				name,
			);
		}
	});

	test("edge case: a reader of the standard output that is gone loses the lines, and client run still ends every task with 0", async () => {
		await using sandbox = await takeSerialSandbox([
			...workStepList,
			...workStepList,
		]);
		const setup = setupOf(sandbox, shortTiming);
		writeFirstTask(setup);
		writeTask(setup.root, {
			id: secondTaskId,
			binding: fileBindingOf(setup),
			verification: [helloCommand],
		});
		const client = startClient(["run", "--config", setup.config]);
		client.child.stdout?.destroy();
		const result = await client.result;
		assert.equal(result.status, 0, result.stderr);
		assert.equal(result.stderr, "");
		for (const taskId of [firstTaskId, secondTaskId]) {
			assert.equal(
				runtimeOf(setup.root, taskId).status,
				statusByName.completed,
				taskId,
			);
		}
	});

	test("edge case: two workers of one serve run two tasks of one repository at once on one copy, and both complete", async () => {
		const heldStepList: Step[] = [agentMarkerStep, ...workStepList];
		await using sandbox = await takeSerialSandbox({
			[firstTaskId]: heldStepList,
			[secondTaskId]: heldStepList,
		});
		const setup = setupOf(sandbox, shortTiming);
		const config = JSON.parse(readFileSync(setup.config, "utf8"));
		writeFileSync(
			setup.config,
			JSON.stringify({
				...config,
				worker: [...config.worker, ...config.worker],
			}),
		);
		for (const id of [firstTaskId, secondTaskId]) {
			writeTask(setup.root, {
				id,
				name: id,
				binding: fileBindingOf(setup),
				verification: [helloCommand],
			});
		}
		const serve = startServe(setup);
		const markerList = await waitForMarkerList(setup, agentMarker, {
			source: serve,
			count: 2,
		});
		markerList.forEach(releaseHold);
		await waitForOutcome(serve, 2);
		assert.deepEqual(
			outcomeListOf({ ...serve.output, status: null })
				.map((line) => [line.task_id, line.outcome])
				.sort(),
			[
				[firstTaskId, "completed"],
				[secondTaskId, "completed"],
			],
		);
		const [first, second] = [firstTaskId, secondTaskId].map((taskId) =>
			executionOf(setup, taskId),
		);
		assert.notEqual(
			textOf(first ?? "", "worker_id"),
			textOf(second ?? "", "worker_id"),
		);
		assert.ok(
			(numberOf(first ?? "", "started_at") ?? 0) <
				(numberOf(second ?? "", "ended_at") ?? 0) &&
				(numberOf(second ?? "", "started_at") ?? 0) <
					(numberOf(first ?? "", "ended_at") ?? 0),
			`${first}\n${second}`,
		);
		await assertStoppedBy(setup, serve);
		const validated = await validate(setup.root);
		assert.equal(validated.status, 0, validated.stdout);
	});

	test("edge case: client stop gives up with stop.timeout after its limit, the default one or the one of client.json, when the process of the lock ignores SIGTERM, also while it cannot read the lock, and sends no SIGKILL", async () => {
		using temporary = mkdtempDisposableSync(join(tmpdir(), "kanthord-serve-"));
		const stopLimitCaseList: StopLimitCase[] = [
			{ name: "default", timing: undefined, limit: defaultStopLimit },
			{
				name: "client.json",
				timing: { stop_limit_second: shortStopLimit / millisecondPerSecond },
				limit: shortStopLimit,
			},
		];
		const endList = await Promise.all(
			stopLimitCaseList.map((stopLimitCase) =>
				stopEndOf(temporary.path, stopLimitCase),
			),
		);
		for (const end of endList) {
			const name = end.stopLimitCase.name;
			assert.equal(end.result.status, 1, `${name}: ${end.result.stderr}`);
			assert.equal(end.result.stdout, "", name);
			assert.deepEqual(
				lineListOf(end.result.stderr),
				[`error.client.stop.timeout ${JSON.stringify({ pid: end.pid })}`],
				name,
			);
			assert.ok(
				end.elapsed >= end.stopLimitCase.limit,
				`${name}: ${end.elapsed}`,
			);
			assert.equal(end.isAlive, true, name);
		}
		const [defaultEnd, shortEnd] = endList;
		assert.ok(
			(shortEnd?.endedAt ?? 0) < (defaultEnd?.endedAt ?? 0),
			`${shortEnd?.elapsed} ${defaultEnd?.elapsed}`,
		);
	});

	test("edge case: a client.json with no timing keeps the default lock window and renewal, and a timing on each bound is accepted", async () => {
		using temporary = mkdtempDisposableSync(join(tmpdir(), "kanthord-serve-"));
		const place = placeOf(temporary.path);
		writeTask(place.root, {
			id: firstTaskId,
			binding: "file:///kanthord-none/remote.git#main",
			verification: [],
		});
		const startedAt = Date.now();
		const serve = startClient(["serve", "--config", place.config]);
		try {
			await waitForHolder(place.client, serve);
			const heldAt = Date.now();
			const held = ownerOf(place.client);
			const heldVisibleAt = held?.visible_at ?? 0;
			assert.ok(
				heldVisibleAt - startedAt >= defaultLockWindow,
				JSON.stringify(held),
			);
			assert.ok(
				heldVisibleAt - heldAt <= defaultLockWindow,
				JSON.stringify(held),
			);
			await waitForRenewal(place.client, held, { source: serve });
			const renewal = (ownerOf(place.client)?.visible_at ?? 0) - heldVisibleAt;
			assert.ok(renewal >= defaultRenewPeriod, String(renewal));
			assert.ok(renewal < defaultLockWindow, String(renewal));
		} finally {
			serve.child.kill("SIGKILL");
		}
		for (const timing of [lowestTiming, highestTiming]) {
			writeFileSync(
				place.config,
				configOf({ network: "kanthord-none", fake: "kanthord-none", timing }),
			);
			const result = await stopOf(place.config);
			assert.equal(result.status, 0, result.stderr);
			assert.deepEqual(lineListOf(result.stdout), [notRunning]);
			assert.equal(result.stderr, "");
		}
	});
});
