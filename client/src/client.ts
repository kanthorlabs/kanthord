import { mkdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import {
	type ClientConfig,
	ClientError,
	ClientErrorCode,
	parseClientConfig,
} from "@kanthord/contracts/src/v1/client.ts";
import type { PlatformKind } from "@kanthord/contracts/src/v1/platform.ts";
import { FileMission } from "./mission.ts";
import { report, writeLine } from "./output.ts";
import { ClientPlatformFactory } from "./platform.ts";
import { FileRepositoryStore } from "./repository.ts";
import { CoderWorker } from "./worker/coder.ts";
import { workerIdListOf } from "./worker-id.ts";

interface WorkerEnd {
	isReady: boolean;
	isFailed: boolean;
}

interface SystemError {
	code: string;
}

const repositoryDirectory = "repository";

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

const loop = async (worker: CoderWorker, kind: PlatformKind): Promise<void> => {
	let result = await worker.run(kind);
	while (result.isAcquired) {
		if (result.line !== undefined) {
			writeLine(result.line);
		}
		result = await worker.run(kind);
	}
};

const runWorker = async (worker: CoderWorker): Promise<WorkerEnd> => {
	const kind = await readyKindOf(worker);
	if (kind === undefined) {
		return { isReady: false, isFailed: false };
	}
	try {
		await loop(worker, kind);
		return { isReady: true, isFailed: false };
	} catch (error) {
		report(error);
		return { isReady: true, isFailed: true };
	}
};

const workerListOf = (file: string, config: ClientConfig): CoderWorker[] => {
	const base = dirname(resolve(file));
	const directory = resolve(base, config.directory);
	const root = resolve(base, config.mission.root);
	mkdirSync(directory, { recursive: true });
	const idList = workerIdListOf(directory, config.worker.length);
	const factory = new ClientPlatformFactory(config.platform);
	const repository = new FileRepositoryStore(
		join(directory, repositoryDirectory),
	);
	return config.worker.map(
		(item, position) =>
			new CoderWorker({
				selector: item.selector,
				mission: new FileMission({ root, workerId: idList[position] ?? "" }),
				factory,
				repository,
				llm: config.llm,
				directory,
			}),
	);
};

export const runClient = async (file: string): Promise<number> => {
	const config = readConfig(file);
	if (config.worker.length === 0) {
		throw new ClientError(ClientErrorCode.workerMissing, { detail: { file } });
	}
	const endList = await Promise.all(workerListOf(file, config).map(runWorker));
	const isFailed =
		endList.some((end) => end.isFailed) || !endList.some((end) => end.isReady);
	return isFailed ? 1 : 0;
};
