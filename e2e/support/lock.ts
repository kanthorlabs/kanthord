import { randomUUID } from "node:crypto";
import {
	chmodSync,
	lstatSync,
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
const nanosecondPerMillisecond = 1_000_000n;
const movedMode = 0o700;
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

interface OwnerRead {
	isRead: boolean;
	owner: Owner | undefined;
}

interface OwnerIdentity {
	inode: bigint;
	modifiedNanosecond: bigint;
}

interface StaleLock {
	key: string;
	token: string | undefined;
	identity: OwnerIdentity | undefined;
}

interface SystemError {
	code: string;
}

const isSystemError = (error: unknown): error is SystemError =>
	error instanceof Error && "code" in error && typeof error.code === "string";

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
	openMoved(away);
	rmSync(away, { recursive: true, force: true });
};

const openMoved = (away: string): void => {
	try {
		chmodDirectory(away);
	} catch {
		return;
	}
};

const chmodDirectory = (away: string): void => {
	if (lstatSync(away).isDirectory()) {
		chmodSync(away, movedMode);
	}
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

const ownerOfText = (text: string): Owner | undefined => {
	try {
		return Owner.parse(JSON.parse(text));
	} catch {
		return undefined;
	}
};

const ownerOf = (directory: string): Owner | undefined => {
	const text = textOf(join(directory, lockName, ownerFile));
	return text === undefined ? undefined : ownerOfText(text);
};

const readOwner = (directory: string): OwnerRead => {
	try {
		return { isRead: true, owner: ownerOf(directory) };
	} catch {
		return { isRead: false, owner: undefined };
	}
};

const identityOf = (directory: string): OwnerIdentity | undefined => {
	try {
		const status = statSync(join(directory, lockName, ownerFile), {
			bigint: true,
		});
		return { inode: status.ino, modifiedNanosecond: status.mtimeNs };
	} catch (error) {
		requireGone(error);
		return undefined;
	}
};

const isSameIdentity = (
	identity: OwnerIdentity,
	other: OwnerIdentity | undefined,
): boolean =>
	other !== undefined &&
	other.inode === identity.inode &&
	other.modifiedNanosecond === identity.modifiedNanosecond;

const isOld = (identity: OwnerIdentity): boolean =>
	Date.now() - Number(identity.modifiedNanosecond / nanosecondPerMillisecond) >
	staleAgeMs;

const unreadStaleOf = (directory: string): StaleLock | undefined => {
	const identity = identityOf(directory);
	if (identity === undefined || !isOld(identity)) {
		return undefined;
	}
	return {
		key: `${identity.inode}-${identity.modifiedNanosecond}`,
		token: undefined,
		identity,
	};
};

const staleOf = (directory: string): StaleLock | undefined => {
	const read = readOwner(directory);
	if (!read.isRead) {
		return unreadStaleOf(directory);
	}
	return read.owner !== undefined && isStale(read.owner)
		? { key: read.owner.token, token: read.owner.token, identity: undefined }
		: undefined;
};

const isStill = (stale: StaleLock, directory: string): boolean => {
	if (stale.identity === undefined) {
		return readToken(directory).token === stale.token;
	}
	return isSameIdentity(stale.identity, identityOf(directory));
};

const removeStale = (stale: StaleLock, params: LockParams): void => {
	if (!isStill(stale, params.directory)) {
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

const breakStale = (stale: StaleLock, params: LockParams): void => {
	const breaker = join(params.directory, `${lockName}-break-${stale.key}`);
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
		const stale = staleOf(params.directory);
		if (stale !== undefined) {
			breakStale(stale, params);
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

class TaskLock implements AsyncDisposable {
	readonly #params: LockParams;

	constructor(params: LockParams) {
		this.#params = params;
	}

	[Symbol.asyncDispose](): Promise<void> {
		return give(this.#params);
	}
}

export const takeLock = async (directory: string): Promise<AsyncDisposable> => {
	const params = { directory, token: randomUUID() };
	await take(params);
	return new TaskLock(params);
};
