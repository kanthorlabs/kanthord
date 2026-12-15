import { type ChildProcess, spawn } from "node:child_process";
import { type FileHandle, open, readFile, stat } from "node:fs/promises";
import { join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { Text } from "@kanthord/contracts/src/text.ts";
import {
	ClientError,
	ClientErrorCode,
	type ClientLockOwner,
} from "@kanthord/contracts/src/v1/client.ts";
import { z } from "zod";
import { ClientMode } from "./client.ts";
import { loadClient, makeClientDirectory } from "./client-config.ts";
import { clientLockOwnerOf, isLockStale } from "./client-lock.ts";
import { reasonOf } from "./directory-file.ts";
import { readLockToken } from "./lock.ts";

interface ServePath {
	line: string;
	error: string;
}

interface ServeParams {
	file: string;
	script: string;
}

interface DetachEnd {
	isEnded: boolean;
}

export interface StoppedClient {
	pid: number | undefined;
}

export interface DetachedClient {
	pid: number | undefined;
	error: string;
}

const serveDirectory = "serve";
const lineFile = "line.jsonl";
const errorFile = "error.log";
const millisecondPerSecond = 1000;
const pollMs = 100;
const runningReason = "EPERM";

const isRunning = (pid: number): boolean => {
	try {
		process.kill(pid, 0);
		return true;
	} catch (error) {
		return reasonOf(error) === runningReason;
	}
};

const isGiven = async (
	directory: string,
	owner: ClientLockOwner,
): Promise<boolean> => {
	const read = await readLockToken(directory);
	return read.isRead && read.token !== owner.token;
};

const signalOf = (pid: number): boolean => {
	try {
		process.kill(pid, "SIGTERM");
		return true;
	} catch {
		return false;
	}
};

export const stopClient = async (
	configFile: string,
): Promise<StoppedClient> => {
	const file = z.parse(Text, configFile);
	const { config, path } = await loadClient(file);
	const directory = path.directory;
	const owner = await clientLockOwnerOf(directory);
	const isLive =
		owner !== undefined && !isLockStale(owner) && isRunning(owner.pid);
	if (!isLive || !signalOf(owner.pid)) {
		return { pid: undefined };
	}
	const deadline =
		Date.now() + config.timing.stop_limit_second * millisecondPerSecond;
	while (Date.now() < deadline) {
		if (!isRunning(owner.pid) || (await isGiven(directory, owner))) {
			return { pid: owner.pid };
		}
		await sleep(pollMs);
	}
	throw new ClientError(ClientErrorCode.stopTimeout, {
		detail: { pid: owner.pid },
	});
};

const sizeOf = async (path: string): Promise<number> => {
	try {
		return (await stat(path)).size;
	} catch {
		return 0;
	}
};

const tailOf = async (path: string, start: number): Promise<string> => {
	try {
		return (await readFile(path)).subarray(start).toString("utf8");
	} catch {
		return "";
	}
};

const holderPidOf = async (directory: string): Promise<number | undefined> => {
	try {
		return (await clientLockOwnerOf(directory))?.pid;
	} catch {
		return undefined;
	}
};

const spawnServe = (
	descriptorList: number[],
	params: ServeParams,
): ChildProcess =>
	spawn(
		process.execPath,
		[
			...process.execArgv,
			params.script,
			ClientMode.serve,
			"--config",
			resolve(params.file),
		],
		{ detached: true, stdio: ["ignore", ...descriptorList] },
	);

const startServeWith = async (
	line: FileHandle,
	path: ServePath,
	params: ServeParams,
): Promise<ChildProcess> => {
	const error = await open(path.error, "a");
	try {
		return spawnServe([line.fd, error.fd], params);
	} finally {
		await error.close();
	}
};

const startServe = async (
	path: ServePath,
	params: ServeParams,
): Promise<ChildProcess> => {
	const line = await open(path.line, "a");
	try {
		return await startServeWith(line, path, params);
	} finally {
		await line.close();
	}
};

export const detachClient = async (
	configFile: string,
	scriptFile: string,
): Promise<DetachedClient> => {
	const file = z.parse(Text, configFile);
	const script = z.parse(Text, scriptFile);
	const directory = (await loadClient(file)).path.directory;
	const output = join(directory, serveDirectory);
	await makeClientDirectory(directory);
	await makeClientDirectory(output);
	const path = {
		line: join(output, lineFile),
		error: join(output, errorFile),
	};
	const start = await sizeOf(path.error);
	const child = await startServe(path, { file, script });
	const end: DetachEnd = { isEnded: false };
	child.on("exit", () => {
		end.isEnded = true;
	});
	child.on("error", () => {
		end.isEnded = true;
	});
	child.unref();
	while (!end.isEnded && (await holderPidOf(directory)) !== child.pid) {
		await sleep(pollMs);
	}
	return end.isEnded
		? { pid: undefined, error: await tailOf(path.error, start) }
		: { pid: child.pid, error: "" };
};
