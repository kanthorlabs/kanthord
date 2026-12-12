import { mkdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import {
	type ClientConfig,
	ClientError,
	ClientErrorCode,
	parseClientConfig,
} from "@kanthord/contracts/src/v1/client.ts";
import type { PlatformKind } from "@kanthord/contracts/src/v1/platform.ts";
import type { TaskStatus } from "@kanthord/contracts/src/v1/task.ts";
import { gitHostMapOf } from "./git-host.ts";
import { FileGiver, FileMission } from "./mission.ts";
import { report, writeLine } from "./output.ts";
import { ClientPlatformFactory } from "./platform.ts";
import { FileRepositoryStore } from "./repository.ts";
import { CoderWorker } from "./worker/coder.ts";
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
	signal: NodeJS.Signals | undefined;
	workerList: CoderWorker[];
}

export interface PausedTask {
	taskId: string;
	status: TaskStatus;
}

interface SystemError {
	code: string;
}

const repositoryDirectory = "repository";
const stopSignalList: NodeJS.Signals[] = ["SIGTERM", "SIGINT", "SIGHUP"];

const isSystemError = (error: unknown): error is SystemError =>
	error instanceof Error && "code" in error && typeof error.code === "string";

const readConfig = (file: string): ClientConfig => {
	let text = "";
	try {
		text = readFileSync(file, "utf8");
	} catch (cause) {
		throw new ClientError(ClientErrorCode.configMissing, {
			cause,
			detail: { file, reason: isSystemError(cause) ? cause.code : "" },
		});
	}
	return parseClientConfig(text, file);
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

const pathListOf = (file: string, config: ClientConfig) => {
	const base = dirname(resolve(file));
	return {
		directory: resolve(base, config.directory),
		root: resolve(base, config.mission.root),
	};
};

const workerSetOf = (file: string, config: ClientConfig): WorkerSet => {
	const path = pathListOf(file, config);
	mkdirSync(path.directory, { recursive: true });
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

const stopOf = (clientStop: ClientStop, signal: NodeJS.Signals): void => {
	if (clientStop.signal !== undefined) {
		return;
	}
	clientStop.signal = signal;
	for (const worker of clientStop.workerList) {
		worker.stop(stoppedErrorOf(signal));
	}
};

const stoppedErrorOf = (signal: NodeJS.Signals): ClientError =>
	new ClientError(ClientErrorCode.clientStopped, { detail: { signal } });

const listen = (clientStop: ClientStop): void => {
	for (const signal of stopSignalList) {
		process.on(signal, () => stopOf(clientStop, signal));
	}
};

const runWorkerList = async (
	file: string,
	clientStop: ClientStop,
): Promise<number> => {
	const config = readConfig(file);
	if (config.worker.length === 0) {
		throw new ClientError(ClientErrorCode.workerMissing, { detail: { file } });
	}
	const workerSet = workerSetOf(file, config);
	await endLeft(workerSet);
	clientStop.workerList.push(...workerSet.workerList);
	if (clientStop.signal !== undefined) {
		return 0;
	}
	const endList = await Promise.all(workerSet.workerList.map(runWorker));
	const isFailed =
		endList.some((end) => end.isFailed) || !endList.some((end) => end.isReady);
	return isFailed ? 1 : 0;
};

export const runClient = async (file: string): Promise<number> => {
	const clientStop: ClientStop = { signal: undefined, workerList: [] };
	listen(clientStop);
	return runWorkerList(file, clientStop);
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
