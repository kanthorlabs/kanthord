import { randomUUID } from "node:crypto";
import {
	mkdirSync,
	readFileSync,
	renameSync,
	rmSync,
	statSync,
	writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { z } from "zod";

const LOCK_STALE_AGE_SECOND = 30;

const lockName = ".lock";
const ownerFile = "owner.json";
const millisecondPerSecond = 1000;
const waitStep = 5;
const waitSpread = 10;
const busyReasonList = ["EEXIST", "ENOTEMPTY", "EISDIR"];
const goneReason = "ENOENT";
const staleAgeMs = LOCK_STALE_AGE_SECOND * millisecondPerSecond;
const giveReadLimit = 5;
const giveRetryMs = 20;

const Owner = z.strictObject({
	token: z.string(),
	pid: z.int(),
	at: z.int(),
});
type Owner = z.infer<typeof Owner>;

const Token = z.looseObject({ token: z.string() });

interface TokenRead {
	isRead: boolean;
	token: string | undefined;
}

interface SystemError {
	code: string;
}

const ignore = (): undefined => undefined;

const isSystemError = (error: unknown): error is SystemError =>
	error instanceof Error && "code" in error && typeof error.code === "string";

const ownerOf = (directory: string): Owner | undefined => {
	try {
		return Owner.parse(
			JSON.parse(readFileSync(join(directory, lockName, ownerFile), "utf8")),
		);
	} catch {
		return undefined;
	}
};

interface LockParams {
	directory: string;
	token: string;
}

const isBusy = (error: unknown): boolean =>
	isSystemError(error) && busyReasonList.includes(error.code);

const requireBusy = (error: unknown): boolean => {
	if (!isBusy(error)) {
		throw error;
	}
	return false;
};

const renameDraft = (draft: string, directory: string): boolean => {
	try {
		renameSync(draft, join(directory, lockName));
		return true;
	} catch (error) {
		rmSync(draft, { recursive: true, force: true });
		return requireBusy(error);
	}
};

const tryTake = (params: LockParams): boolean => {
	const draft = join(params.directory, `${lockName}-draft-${params.token}`);
	mkdirSync(draft);
	writeFileSync(
		join(draft, ownerFile),
		JSON.stringify({ token: params.token, pid: process.pid, at: Date.now() }),
	);
	return renameDraft(draft, params.directory);
};

const isStale = (owner: Owner): boolean => Date.now() - owner.at > staleAgeMs;

const requireGone = (error: unknown): void => {
	if (!isSystemError(error) || error.code !== goneReason) {
		throw error;
	}
};

const removeAway = (path: string, away: string): void => {
	try {
		renameSync(path, away);
	} catch (error) {
		requireGone(error);
		return;
	}
	rmSync(away, { recursive: true, force: true });
};

const tokenOfText = (text: string): string | undefined => {
	try {
		return Token.parse(JSON.parse(text)).token;
	} catch {
		return undefined;
	}
};

const textOf = (file: string): string | undefined => {
	try {
		return readFileSync(file, "utf8");
	} catch (error) {
		requireGone(error);
		return undefined;
	}
};

const tokenOf = (directory: string): string | undefined => {
	const text = textOf(join(directory, lockName, ownerFile));
	return text === undefined ? undefined : tokenOfText(text);
};

const readToken = (directory: string): TokenRead => {
	try {
		return { isRead: true, token: tokenOf(directory) };
	} catch {
		return { isRead: false, token: undefined };
	}
};

const removeStale = (stale: Owner, params: LockParams): void => {
	if (readToken(params.directory).token !== stale.token) {
		return;
	}
	removeAway(
		join(params.directory, lockName),
		join(params.directory, `${lockName}-dead-${params.token}`),
	);
};

const ageMsOf = (path: string): number => {
	try {
		return Date.now() - statSync(path).mtimeMs;
	} catch {
		return 0;
	}
};

const removeDeadBreaker = (breaker: string, params: LockParams): void => {
	if (ageMsOf(breaker) > staleAgeMs) {
		removeAway(breaker, `${breaker}-dead-${params.token}`);
	}
};

const makeBreaker = (breaker: string, params: LockParams): boolean => {
	try {
		mkdirSync(breaker);
		return true;
	} catch {
		removeDeadBreaker(breaker, params);
		return false;
	}
};

const breakStale = (stale: Owner, params: LockParams): void => {
	const breaker = join(params.directory, `${lockName}-break-${stale.token}`);
	if (!makeBreaker(breaker, params)) {
		return;
	}
	try {
		removeStale(stale, params);
	} finally {
		rmSync(breaker, { recursive: true, force: true });
	}
};

const take = async (params: LockParams): Promise<void> => {
	while (!tryTake(params)) {
		const owner = ownerOf(params.directory);
		if (owner !== undefined && isStale(owner)) {
			breakStale(owner, params);
		}
		await sleep(waitStep + Math.random() * waitSpread);
	}
};

const givenTokenOf = async (directory: string): Promise<string | undefined> => {
	for (let attempt = 1; attempt < giveReadLimit; attempt += 1) {
		const read = readToken(directory);
		if (read.isRead) {
			return read.token;
		}
		await sleep(giveRetryMs);
	}
	return tokenOf(directory);
};

const give = async (params: LockParams): Promise<void> => {
	if ((await givenTokenOf(params.directory)) !== params.token) {
		return;
	}
	removeAway(
		join(params.directory, lockName),
		join(params.directory, `${lockName}-released-${params.token}`),
	);
};

export const withLock = async <Result>(
	directory: string,
	use: () => Promise<Result>,
): Promise<Result> => {
	const params = { directory, token: randomUUID() };
	await take(params);
	let result: Result;
	try {
		result = await use();
	} catch (error) {
		await give(params).catch(ignore);
		throw error;
	}
	await give(params);
	return result;
};
