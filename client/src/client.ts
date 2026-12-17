import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { credentialWarningOf } from "@kanthord/agent/src/credential.ts";
import { errorListOf, KanthordError } from "@kanthord/contracts/src/error.ts";
import { Text } from "@kanthord/contracts/src/text.ts";
import {
	type ClientConfig,
	ClientError,
	ClientErrorCode,
} from "@kanthord/contracts/src/v1/client.ts";
import {
	modelTextOf,
	PlatformKind,
} from "@kanthord/contracts/src/v1/platform.ts";
import type { TaskStatus } from "@kanthord/contracts/src/v1/task.ts";
import { z } from "zod";
import {
	type ClientPath,
	loadClient,
	makeClientDirectory,
} from "./client-config.ts";
import { ClientLock } from "./client-lock.ts";
import { gitHostMapOf, requireGitHostVariable } from "./git-host.ts";
import { heldOf, requireGiven } from "./lock.ts";
import { FileMission } from "./mission.ts";
import { FileGiver } from "./mission-giver.ts";
import type { Variant } from "./mission-store.ts";
import { report, writeLine } from "./output.ts";
import { ClientPlatformFactory } from "./platform.ts";
import { FileRepositoryStore } from "./repository.ts";
import { revisionOf } from "./revision.ts";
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
	variant: Variant;
}

interface ClientStop {
	mode: ClientMode;
	acquirePeriodMs: number;
	reason: KanthordError | undefined;
	lost: KanthordError | undefined;
	workerList: CoderWorker[];
	wait: AbortController;
}

interface ServeWatch {
	reason: string;
}

export interface PausedTask {
	taskId: string;
	status: TaskStatus;
}

export interface MessagedTask {
	taskId: string;
	executionId: string;
	messageId: string;
}

const MessageParams = z.object({
	taskId: z.string(),
	text: z.string(),
});
export type MessageParams = z.infer<typeof MessageParams>;

export const ClientMode = {
	run: "run",
	serve: "serve",
} as const;
export type ClientMode = (typeof ClientMode)[keyof typeof ClientMode];

const repositoryDirectory = "repository";
const stopSignalList: NodeJS.Signals[] = ["SIGTERM", "SIGINT", "SIGHUP"];
const millisecondPerSecond = 1000;

const ignore = (): undefined => undefined;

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
	const kind = await readyKindOf(worker);
	if (kind === undefined || worker.isStopped) {
		return;
	}
	end.isReady = true;
	while (!worker.isStopped) {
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
	sleep(clientStop.acquirePeriodMs, undefined, {
		signal: clientStop.wait.signal,
	}).catch(ignore);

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

const workerSetOf = async (
	path: ClientPath,
	config: ClientConfig,
): Promise<WorkerSet> => {
	const revision = await revisionOf();
	const idList = await workerIdListOf(path.directory, config.worker.length);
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
		(workerId) =>
			new FileMission({
				root: path.root,
				workerId,
				directory: path.directory,
			}),
	);
	const gitHostMap = gitHostMapOf(config.git.host);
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
						revision,
						directory: path.directory,
						platform: config.platform,
						repositoryConfig: config.repository ?? {},
						identity,
						gitHostMap,
						heartbeatPeriodMs:
							config.timing.heartbeat_period_second * millisecondPerSecond,
					}),
				];
	});
	const variant = {
		platform: PlatformKind.container,
		model: modelTextOf(config.llm),
		revision,
	};
	return { workerList, missionList, factoryList, variant };
};

const endLeft = async (workerSet: WorkerSet): Promise<void> => {
	for (const factory of workerSet.factoryList) {
		await factory.removeLeft();
	}
	for (const mission of workerSet.missionList) {
		(await mission.endLeft(workerSet.variant)).forEach(writeLine);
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

const warnCredential = async (config: ClientConfig): Promise<void> => {
	const directory = config.platform.container?.credential;
	const path = config.llm.credential?.path;
	const warning =
		directory === undefined || path === undefined
			? undefined
			: await credentialWarningOf({ directory, path });
	if (warning !== undefined) {
		process.stderr.write(`${warning}\n`);
	}
};

export const runClient = async (
	configFile: string,
	clientMode: ClientMode,
): Promise<number> => {
	const file = z.parse(Text, configFile);
	const mode = z.parse(z.enum(ClientMode), clientMode);
	const clientStop: ClientStop = {
		mode,
		acquirePeriodMs: 0,
		reason: undefined,
		lost: undefined,
		workerList: [],
		wait: new AbortController(),
	};
	listen(clientStop);
	const { config, path } = await loadClient(file);
	clientStop.acquirePeriodMs =
		config.timing.acquire_period_second * millisecondPerSecond;
	if (config.worker.length === 0) {
		throw new ClientError(ClientErrorCode.workerMissing, { detail: { file } });
	}
	requireGitHostVariable(config.git.host);
	await warnCredential(config);
	await makeClientDirectory(path.directory);
	const lock = new ClientLock({
		directory: path.directory,
		windowMs: config.timing.lock_window_second * millisecondPerSecond,
		renewMs: config.timing.lock_renew_second * millisecondPerSecond,
	});
	lock.signal.addEventListener(
		"abort",
		() => lose(clientStop, lock.signal.reason),
		{ once: true },
	);
	await lock.take();
	const held = await heldOf(
		workerSetOf(path, config)
			.then((workerSet) => runWorkerSet(workerSet, clientStop))
			.then((code) => exitCodeOf(clientStop, code)),
		lock,
	);
	return requireGiven(held);
};

export const pauseTask = async (
	configFile: string,
	id: string,
): Promise<PausedTask> => {
	const file = z.parse(Text, configFile);
	const taskId = z.parse(Text, id);
	const { path } = await loadClient(file);
	const giver = new FileGiver({ root: path.root });
	const runtime = await giver.pause({ taskId });
	return { taskId, status: runtime.status };
};

export const messageTask = async (
	configFile: string,
	value: MessageParams,
): Promise<MessagedTask> => {
	const file = z.parse(Text, configFile);
	const params = z.parse(MessageParams, value);
	const { path } = await loadClient(file);
	const giver = new FileGiver({ root: path.root });
	const message = await giver.message.add(params);
	return {
		taskId: params.taskId,
		executionId: message.execution_id,
		messageId: message.id,
	};
};
