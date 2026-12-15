import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import {
	chmodSync,
	existsSync,
	mkdirSync,
	readFileSync,
	renameSync,
	writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import {
	type AgentProcess,
	endOf,
	type Run,
	runClient,
	startClient,
	Wait,
	type WaitParams,
} from "./agent.ts";
import {
	type ClientSetup,
	configOf,
	fileBindingOf,
	lineListOf,
	recordListOf,
	runtimePathOf,
	type Timing,
	writeTask,
} from "./client.ts";
import { ProcessLimit } from "./limit.ts";
import {
	type HeldSandbox,
	SandboxLease,
	type Script,
	sandboxOf,
} from "./sandbox.ts";
import { completeLineListOf } from "./transcript.ts";

interface Owner {
	token: string;
	pid: number;
	visible_at: number;
}

export interface FileCase {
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

export interface StopLimitCase {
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
export const firstTaskId = "task_01M97XEYRA9D1B7D0JV2Y94561";
export const secondTaskId = "task_01M97XEYRA9D1B7D0JV2Y94562";
export const helloCommand = "test -f hello.txt";
export const defaultLockWindow = 60_000;
export const notRunning = JSON.stringify({ status: "not_running" });
export const statusByName = {
	blocked: -1,
	pending: 0,
	executing: 2,
	completed: 3,
};

export const lockOf = (client: string): string => join(client, ".lock");

export const ownerFileOf = (client: string): string =>
	join(lockOf(client), "owner.json");

export const ownerOf = (client: string): Owner | undefined => {
	try {
		return JSON.parse(readFileSync(ownerFileOf(client), "utf8"));
	} catch {
		return undefined;
	}
};

export const writeOwner = (client: string, owner: Owner): void => {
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

export const startServe = (setup: ClientSetup): AgentProcess =>
	startClient(["serve", "--config", setup.config]);

export const stopOf = (config: string): Promise<Run> =>
	runClient(["stop", "--config", config]);

export const waitForHolder = async (
	client: string,
	serve: AgentProcess,
): Promise<void> => {
	const wait = new Wait({ source: serve });
	while (!(ownerOf(client)?.pid === serve.child.pid)) {
		await wait.next();
	}
};

export const waitForOutcome = async (
	serve: AgentProcess,
	count: number,
): Promise<void> => {
	const wait = new Wait({ source: serve });
	while (!(completeLineListOf(serve.output.stdout).length >= count)) {
		await wait.next();
	}
};

export const waitForLine = async (
	agentProcess: AgentProcess,
): Promise<void> => {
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

export const waitForStderr = async (
	agentProcess: AgentProcess,
	text: string,
): Promise<void> => {
	const wait = new Wait({ source: agentProcess });
	while (!agentProcess.output.stderr.includes(text)) {
		await wait.next();
	}
};

export const waitForRenewal = async (
	client: string,
	held: Owner | undefined,
	params: WaitParams,
): Promise<void> => {
	const wait = new Wait(params);
	while (!((ownerOf(client)?.visible_at ?? 0) > (held?.visible_at ?? 0))) {
		await wait.next();
	}
};

export const writeFirstTask = (setup: ClientSetup): void =>
	writeTask(setup.root, {
		id: firstTaskId,
		binding: fileBindingOf(setup),
		verification: [helloCommand],
	});

export const executionOf = (setup: ClientSetup, taskId: string): string => {
	const record = recordListOf(setup.root, "execution").find((item) =>
		item.includes(`\ntask_id: ${taskId}\n`),
	);
	assert.ok(record, `no execution of ${taskId}`);
	return record;
};

export const assertStoppedBy = async (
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

export const placeOf = (directory: string, timing?: Timing): Place => {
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

export const startSleeper = async (isDeaf: boolean): Promise<AgentProcess> => {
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

export const stopEndOf = async (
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

export const deadPidOf = async (): Promise<number> => {
	const child = spawn(process.execPath, ["-e", ""]);
	await new Promise((settle) => child.on("close", settle));
	return child.pid ?? 0;
};

export const makeFile = (fileCase: FileCase): void => {
	if (fileCase.text === undefined) {
		mkdirSync(fileCase.file, { recursive: true });
		return;
	}
	mkdirSync(dirname(fileCase.file), { recursive: true });
	writeFileSync(fileCase.file, fileCase.text);
};

export const killLeft = (pid: number): void => {
	if (pid > 0 && isAlive(pid)) {
		process.kill(pid, "SIGKILL");
	}
};

export const killGroup = (caller: AgentProcess): void => {
	try {
		process.kill(-(caller.child.pid ?? 0), "SIGKILL");
	} catch {
		return;
	}
};

export const writePendingTask = (setup: ClientSetup): void => {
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

export const assertDetached = async (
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

export const assertNotRunning = async (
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

export const setOwnerReadable = (client: string, isReadable: boolean): void =>
	chmodSync(ownerFileOf(client), isReadable ? 0o644 : 0o000);

export const setLockWritable = (client: string): void => {
	if (!existsSync(lockOf(client))) {
		return;
	}
	chmodSync(lockOf(client), 0o755);
};

export const invalidLineOf = (
	file: string,
	detail: Record<string, unknown>,
): string =>
	`${file}: error.client.directory.invalid ${JSON.stringify(detail)}`;

export const takeSerialSandbox = async (
	script: Script,
): Promise<HeldSandbox> => {
	await using stack = new AsyncDisposableStack();
	stack.use(await containerLimit.take());
	const sandbox = stack.use(await sandboxOf(script));
	return new SandboxLease(sandbox, stack.move());
};
