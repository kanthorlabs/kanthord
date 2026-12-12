import { spawn } from "node:child_process";
import {
	closeSync,
	lstatSync,
	mkdirSync,
	openSync,
	readFileSync,
	readlinkSync,
	realpathSync,
	statSync,
} from "node:fs";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { errorListOf, KanthordError } from "@kanthord/contracts/src/error.ts";
import {
	type ClientConfig,
	ClientError,
	ClientErrorCode,
	parseClientConfig,
} from "@kanthord/contracts/src/v1/client.ts";
import type { PlatformKind } from "@kanthord/contracts/src/v1/platform.ts";
import type { TaskStatus } from "@kanthord/contracts/src/v1/task.ts";
import { ACQUIRE_PERIOD_SECOND, CLIENT_STOP_LIMIT_SECOND } from "./constant.ts";
import { reasonOf } from "./directory-file.ts";
import { gitHostMapOf } from "./git-host.ts";
import {
	ClientLock,
	clientLockOwnerOf,
	isLockStale,
	lockTokenOf,
} from "./lock.ts";
import { FileGiver, FileMission } from "./mission.ts";
import { report, writeLine } from "./output.ts";
import { ClientPlatformFactory } from "./platform.ts";
import { FileRepositoryStore } from "./repository.ts";
import { CoderWorker, type WorkerResult } from "./worker/coder.ts";
import { workerIdListOf } from "./worker-id.ts";

interface WorkerEnd {
	isReady: boolean;
	isFailed: boolean;
}

interface WorkerSet {
	workerList: CoderWorker[];
	missionList: FileMission[];
	factoryList: ClientPlatformFactory[];
}

interface ClientStop {
	mode: ClientMode;
	reason: KanthordError | undefined;
	lost: KanthordError | undefined;
	workerList: CoderWorker[];
	wait: AbortController;
}

interface ClientPath {
	directory: string;
	root: string;
}

interface ServeWatch {
	reason: string;
}

interface DetachEnd {
	isEnded: boolean;
}

export interface PausedTask {
	taskId: string;
	status: TaskStatus;
}

export interface StoppedClient {
	pid: number | undefined;
}

export interface DetachedClient {
	pid: number | undefined;
	error: string;
}

export const ClientMode = {
	run: "run",
	serve: "serve",
} as const;
export type ClientMode = (typeof ClientMode)[keyof typeof ClientMode];

const repositoryDirectory = "repository";
const serveDirectory = "serve";
const lineFile = "line.jsonl";
const errorFile = "error.log";
const stopSignalList: NodeJS.Signals[] = ["SIGTERM", "SIGINT", "SIGHUP"];
const millisecondPerSecond = 1000;
const acquirePeriodMs = ACQUIRE_PERIOD_SECOND * millisecondPerSecond;
const stopLimitMs = CLIENT_STOP_LIMIT_SECOND * millisecondPerSecond;
const pollMs = 100;
const parentStep = "..";
const runningReason = "EPERM";
const linkLimit = 40;

const ignore = (): undefined => undefined;

const configMissingOf = (file: string, cause: unknown): ClientError =>
	new ClientError(ClientErrorCode.configMissing, {
		cause,
		detail: { file, reason: reasonOf(cause) },
	});

const isEntry = (path: string): boolean => {
	try {
		lstatSync(path);
		return true;
	} catch {
		return false;
	}
};

const existingOf = (path: string): string => {
	let existing = path;
	while (!isEntry(existing) && dirname(existing) !== existing) {
		existing = dirname(existing);
	}
	return existing;
};

const realOf = (path: string): string | undefined => {
	try {
		return realpathSync.native(path);
	} catch {
		return undefined;
	}
};

const linkTargetOf = (path: string): string | undefined => {
	try {
		return resolve(realpathSync.native(dirname(path)), readlinkSync(path));
	} catch {
		return undefined;
	}
};

const canonicalOf = (path: string): string => {
	let current = path;
	for (let count = 0; count < linkLimit; count += 1) {
		const existing = existingOf(current);
		const rest = relative(existing, current);
		const real = realOf(existing);
		if (real !== undefined) {
			return join(real, rest);
		}
		const target = linkTargetOf(existing);
		if (target === undefined) {
			return current;
		}
		current = join(target, rest);
	}
	return current;
};

const isWithin = (inner: string, outer: string): boolean => {
	const step = relative(outer, inner);
	return (
		step !== parentStep &&
		!step.startsWith(`${parentStep}${sep}`) &&
		!isAbsolute(step)
	);
};

const pathListOf = (file: string, config: ClientConfig): ClientPath => {
	const base = dirname(resolve(file));
	return {
		directory: resolve(base, config.directory),
		root: resolve(base, config.mission.root),
	};
};

const requireApart = (file: string, path: ClientPath): void => {
	const directory = canonicalOf(path.directory);
	const root = canonicalOf(path.root);
	if (isWithin(directory, root) || isWithin(root, directory)) {
		throw new ClientError(ClientErrorCode.configInvalid, {
			detail: { file, path: ["directory"] },
		});
	}
};

const makeDirectory = (directory: string): void => {
	try {
		mkdirSync(directory, { recursive: true });
	} catch (cause) {
		throw new ClientError(ClientErrorCode.directoryInvalid, {
			cause,
			detail: { file: directory, reason: reasonOf(cause) },
		});
	}
};

const readConfig = (file: string): ClientConfig => {
	let text = "";
	try {
		text = readFileSync(file, "utf8");
	} catch (cause) {
		throw configMissingOf(file, cause);
	}
	const config = parseClientConfig(text, file);
	requireApart(file, pathListOf(file, config));
	return config;
};

const readyKindOf = async (
	worker: CoderWorker,
): Promise<PlatformKind | undefined> => {
	try {
		return await worker.ready();
	} catch (error) {
		report(error);
		return undefined;
	}
};

const loop = async (worker: CoderWorker, end: WorkerEnd): Promise<void> => {
	while (!worker.isStopped) {
		const kind = await readyKindOf(worker);
		if (kind === undefined || worker.isStopped) {
			return;
		}
		end.isReady = true;
		const result = await worker.run(kind);
		if (!result.isAcquired) {
			return;
		}
		if (result.line !== undefined) {
			writeLine(result.line);
		}
	}
};

const runWorker = async (worker: CoderWorker): Promise<WorkerEnd> => {
	const end = { isReady: false, isFailed: false };
	try {
		await loop(worker, end);
	} catch (error) {
		report(error);
		end.isFailed = true;
	}
	return end;
};

const reportedOf = (error: unknown): KanthordError | AggregateError =>
	error instanceof KanthordError || error instanceof AggregateError
		? error
		: new ClientError(ClientErrorCode.executionUnexpected, {
				cause: error,
				detail: {
					name: error instanceof Error ? error.constructor.name : typeof error,
				},
			});

const reasonTextOf = (error: KanthordError | AggregateError): string =>
	errorListOf(error)
		.map((item) => `${item.code} ${JSON.stringify(item.detail)}`)
		.join("\n");

const reportChanged = (watch: ServeWatch, error: unknown): void => {
	const reported = reportedOf(error);
	const reason = reasonTextOf(reported);
	if (reason === watch.reason) {
		return;
	}
	watch.reason = reason;
	report(reported);
};

const writtenOf = (result: WorkerResult): boolean => {
	if (result.line !== undefined) {
		writeLine(result.line);
	}
	return result.isAcquired;
};

const serveOnce = async (
	worker: CoderWorker,
	watch: ServeWatch,
): Promise<boolean> => {
	try {
		const kind = await worker.ready();
		watch.reason = "";
		return writtenOf(await worker.run(kind));
	} catch (error) {
		reportChanged(watch, error);
		return false;
	}
};

const waitPeriod = (clientStop: ClientStop): Promise<void> =>
	sleep(acquirePeriodMs, undefined, { signal: clientStop.wait.signal }).catch(
		ignore,
	);

const serveWorker = async (
	worker: CoderWorker,
	clientStop: ClientStop,
): Promise<void> => {
	const watch = { reason: "" };
	while (!worker.isStopped) {
		const isAcquired = await serveOnce(worker, watch);
		if (!isAcquired && !worker.isStopped) {
			await waitPeriod(clientStop);
		}
	}
};

const workerSetOf = (path: ClientPath, config: ClientConfig): WorkerSet => {
	const idList = workerIdListOf(path.directory, config.worker.length);
	const identity = { name: config.git.name, email: config.git.email };
	const factoryList = idList.map(
		(workerId) =>
			new ClientPlatformFactory({
				config: config.platform,
				git: identity,
				workerId,
			}),
	);
	const repository = new FileRepositoryStore(
		join(path.directory, repositoryDirectory),
	);
	const missionList = idList.map(
		(workerId) => new FileMission({ root: path.root, workerId }),
	);
	const gitHostMap = gitHostMapOf();
	const workerList = config.worker.flatMap((item, position) => {
		const mission = missionList[position];
		const factory = factoryList[position];
		return mission === undefined || factory === undefined
			? []
			: [
					new CoderWorker({
						selector: item.selector,
						mission,
						factory,
						repository,
						llm: config.llm,
						directory: path.directory,
						repositoryConfig: config.repository ?? {},
						identity,
						gitHostMap,
					}),
				];
	});
	return { workerList, missionList, factoryList };
};

const endLeft = async (workerSet: WorkerSet): Promise<void> => {
	for (const factory of workerSet.factoryList) {
		await factory.removeLeft();
	}
	for (const mission of workerSet.missionList) {
		(await mission.endLeft()).forEach(writeLine);
	}
};

const halt = (clientStop: ClientStop, reason: KanthordError): void => {
	if (clientStop.reason !== undefined) {
		return;
	}
	clientStop.reason = reason;
	clientStop.wait.abort();
	for (const worker of clientStop.workerList) {
		worker.stop(reason);
	}
};

const lose = (clientStop: ClientStop, error: ClientError): void => {
	clientStop.lost = error;
	halt(clientStop, error);
};

const stoppedErrorOf = (signal: NodeJS.Signals): ClientError =>
	new ClientError(ClientErrorCode.clientStopped, { detail: { signal } });

const listen = (clientStop: ClientStop): void => {
	for (const signal of stopSignalList) {
		process.on(signal, () => halt(clientStop, stoppedErrorOf(signal)));
	}
};

const runList = async (workerList: CoderWorker[]): Promise<number> => {
	const endList = await Promise.all(workerList.map(runWorker));
	const isFailed =
		endList.some((end) => end.isFailed) || !endList.some((end) => end.isReady);
	return isFailed ? 1 : 0;
};

const serveList = async (
	workerList: CoderWorker[],
	clientStop: ClientStop,
): Promise<number> => {
	await Promise.all(
		workerList.map((worker) => serveWorker(worker, clientStop)),
	);
	return 0;
};

const runWorkerSet = async (
	workerSet: WorkerSet,
	clientStop: ClientStop,
): Promise<number> => {
	await endLeft(workerSet);
	clientStop.workerList.push(...workerSet.workerList);
	if (clientStop.reason !== undefined) {
		return 0;
	}
	return clientStop.mode === ClientMode.run
		? runList(workerSet.workerList)
		: serveList(workerSet.workerList, clientStop);
};

const exitCodeOf = (clientStop: ClientStop, code: number): number => {
	if (clientStop.lost === undefined) {
		return code;
	}
	report(clientStop.lost);
	return 1;
};

export const runClient = async (
	file: string,
	mode: ClientMode,
): Promise<number> => {
	const clientStop: ClientStop = {
		mode,
		reason: undefined,
		lost: undefined,
		workerList: [],
		wait: new AbortController(),
	};
	listen(clientStop);
	const config = readConfig(file);
	if (config.worker.length === 0) {
		throw new ClientError(ClientErrorCode.workerMissing, { detail: { file } });
	}
	const path = pathListOf(file, config);
	makeDirectory(path.directory);
	const lock = new ClientLock({
		directory: path.directory,
		lose: (error) => lose(clientStop, error),
	});
	await lock.take();
	try {
		const code = await runWorkerSet(workerSetOf(path, config), clientStop);
		return exitCodeOf(clientStop, code);
	} finally {
		lock.give();
	}
};

export const pauseTask = async (
	file: string,
	taskId: string,
): Promise<PausedTask> => {
	const config = readConfig(file);
	const giver = new FileGiver({ root: pathListOf(file, config).root });
	const runtime = await giver.pause({ taskId });
	return { taskId, status: runtime.status };
};

const isRunning = (pid: number): boolean => {
	try {
		process.kill(pid, 0);
		return true;
	} catch (error) {
		return reasonOf(error) === runningReason;
	}
};

const signalOf = (pid: number): boolean => {
	try {
		process.kill(pid, "SIGTERM");
		return true;
	} catch {
		return false;
	}
};

export const stopClient = async (file: string): Promise<StoppedClient> => {
	const config = readConfig(file);
	const directory = pathListOf(file, config).directory;
	const owner = clientLockOwnerOf(directory);
	const isLive =
		owner !== undefined && !isLockStale(owner) && isRunning(owner.pid);
	if (!isLive || !signalOf(owner.pid)) {
		return { pid: undefined };
	}
	const deadline = Date.now() + stopLimitMs;
	while (Date.now() < deadline) {
		if (!isRunning(owner.pid) || lockTokenOf(directory) !== owner.token) {
			return { pid: owner.pid };
		}
		await sleep(pollMs);
	}
	throw new ClientError(ClientErrorCode.stopTimeout, {
		detail: { pid: owner.pid },
	});
};

const sizeOf = (path: string): number => {
	try {
		return statSync(path).size;
	} catch {
		return 0;
	}
};

const tailOf = (path: string, start: number): string => {
	try {
		return readFileSync(path).subarray(start).toString("utf8");
	} catch {
		return "";
	}
};

const holderPidOf = (directory: string): number | undefined => {
	try {
		return clientLockOwnerOf(directory)?.pid;
	} catch {
		return undefined;
	}
};

export const detachClient = async (
	file: string,
	script: string,
): Promise<DetachedClient> => {
	const config = readConfig(file);
	const directory = pathListOf(file, config).directory;
	const output = join(directory, serveDirectory);
	makeDirectory(directory);
	makeDirectory(output);
	const errorPath = join(output, errorFile);
	const start = sizeOf(errorPath);
	const lineDescriptor = openSync(join(output, lineFile), "a");
	const errorDescriptor = openSync(errorPath, "a");
	const child = spawn(
		process.execPath,
		[...process.execArgv, script, ClientMode.serve, "--config", resolve(file)],
		{ detached: true, stdio: ["ignore", lineDescriptor, errorDescriptor] },
	);
	closeSync(lineDescriptor);
	closeSync(errorDescriptor);
	const end: DetachEnd = { isEnded: false };
	child.on("exit", () => {
		end.isEnded = true;
	});
	child.on("error", () => {
		end.isEnded = true;
	});
	child.unref();
	while (!end.isEnded && holderPidOf(directory) !== child.pid) {
		await sleep(pollMs);
	}
	return end.isEnded
		? { pid: undefined, error: tailOf(errorPath, start) }
		: { pid: child.pid, error: "" };
};
