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
import {
	ClientError,
	ClientErrorCode,
	ClientLockOwner,
} from "@kanthord/contracts/src/v1/client.ts";
import { z } from "zod";
import {
	CLIENT_LOCK_RENEW_SECOND,
	CLIENT_LOCK_WINDOW_SECOND,
	LOCK_STALE_AGE_SECOND,
} from "./constant.ts";
import { readDirectoryFile, reasonOf } from "./directory-file.ts";

const lockName = ".lock";
const ownerFile = "owner.json";
const millisecondPerSecond = 1000;
const waitStep = 5;
const waitSpread = 10;
const busyReasonList = ["EEXIST", "ENOTEMPTY", "EISDIR"];
const clientBusyReasonList = [...busyReasonList, "ENOTDIR"];
const goneReason = "ENOENT";
const goneLimit = 3;
const staleAgeMs = LOCK_STALE_AGE_SECOND * millisecondPerSecond;
const windowMs = CLIENT_LOCK_WINDOW_SECOND * millisecondPerSecond;
const renewMs = CLIENT_LOCK_RENEW_SECOND * millisecondPerSecond;

const Owner = z.strictObject({
	token: z.string(),
	pid: z.int(),
	at: z.int(),
});
type Owner = z.infer<typeof Owner>;

const Token = z.looseObject({ token: z.string() });

interface LockParams {
	directory: string;
	token: string;
}

interface TakeParams {
	lock: LockParams;
	owner: Record<string, unknown>;
	busyReasonList: string[];
}

interface FreeParams {
	directory: string;
	goneCount: number;
}

export interface ClientLockParams {
	directory: string;
	lose: (error: ClientError) => void;
}

const ownerPathOf = (directory: string): string =>
	join(directory, lockName, ownerFile);

const ownerOf = (directory: string): Owner | undefined => {
	try {
		return Owner.parse(
			JSON.parse(readFileSync(ownerPathOf(directory), "utf8")),
		);
	} catch {
		return undefined;
	}
};

export const lockTokenOf = (directory: string): string | undefined => {
	try {
		return Token.parse(JSON.parse(readFileSync(ownerPathOf(directory), "utf8")))
			.token;
	} catch {
		return undefined;
	}
};

const requireBusy = (error: unknown, reasonList: string[]): boolean => {
	if (!reasonList.includes(reasonOf(error))) {
		throw error;
	}
	return false;
};

const renameDraft = (draft: string, params: TakeParams): boolean => {
	try {
		renameSync(draft, join(params.lock.directory, lockName));
		return true;
	} catch (error) {
		rmSync(draft, { recursive: true, force: true });
		return requireBusy(error, params.busyReasonList);
	}
};

const tryTake = (params: TakeParams): boolean => {
	const draft = join(
		params.lock.directory,
		`${lockName}-draft-${params.lock.token}`,
	);
	mkdirSync(draft);
	writeFileSync(join(draft, ownerFile), JSON.stringify(params.owner));
	return renameDraft(draft, params);
};

const isStale = (owner: Owner): boolean => Date.now() - owner.at > staleAgeMs;

const requireGone = (error: unknown): void => {
	if (reasonOf(error) !== goneReason) {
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

const removeStale = (staleToken: string, params: LockParams): void => {
	if (lockTokenOf(params.directory) !== staleToken) {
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

const breakStale = (staleToken: string, params: LockParams): void => {
	const breaker = join(params.directory, `${lockName}-break-${staleToken}`);
	if (!makeBreaker(breaker, params)) {
		return;
	}
	try {
		removeStale(staleToken, params);
	} finally {
		rmSync(breaker, { recursive: true, force: true });
	}
};

const waitShortly = (): Promise<void> =>
	sleep(waitStep + Math.random() * waitSpread);

const taskTakeOf = (params: LockParams): TakeParams => ({
	lock: params,
	owner: { token: params.token, pid: process.pid, at: Date.now() },
	busyReasonList,
});

const take = async (params: LockParams): Promise<void> => {
	while (!tryTake(taskTakeOf(params))) {
		const owner = ownerOf(params.directory);
		if (owner !== undefined && isStale(owner)) {
			breakStale(owner.token, params);
		}
		await waitShortly();
	}
};

const give = (params: LockParams): void => {
	if (lockTokenOf(params.directory) !== params.token) {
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
	try {
		return await use();
	} finally {
		give(params);
	}
};

export const clientLockOwnerOf = (
	directory: string,
): ClientLockOwner | undefined =>
	readDirectoryFile(ownerPathOf(directory), ClientLockOwner);

export const isLockStale = (owner: ClientLockOwner): boolean =>
	Date.now() > owner.visible_at;

const looseOwnerOf = (directory: string): ClientLockOwner | undefined => {
	try {
		return clientLockOwnerOf(directory);
	} catch {
		return undefined;
	}
};

const requireFree = (
	owner: ClientLockOwner | undefined,
	params: FreeParams,
): void => {
	if (owner !== undefined && !isLockStale(owner)) {
		throw new ClientError(ClientErrorCode.directoryBusy, {
			detail: { pid: owner.pid, visible_at: owner.visible_at },
		});
	}
	if (params.goneCount > goneLimit) {
		throw new ClientError(ClientErrorCode.directoryInvalid, {
			detail: { file: ownerPathOf(params.directory), reason: goneReason },
		});
	}
};

export class ClientLock {
	readonly #params: ClientLockParams;
	readonly #lock: LockParams;
	#timer: NodeJS.Timeout | undefined;
	#isLost = false;

	constructor(params: ClientLockParams) {
		this.#params = params;
		this.#lock = { directory: params.directory, token: randomUUID() };
	}

	async take(): Promise<void> {
		let goneCount = 0;
		while (!this.#tryTake()) {
			const owner = clientLockOwnerOf(this.#lock.directory);
			goneCount = owner === undefined ? goneCount + 1 : 0;
			requireFree(owner, { directory: this.#lock.directory, goneCount });
			if (owner !== undefined) {
				breakStale(owner.token, this.#lock);
			}
			await waitShortly();
		}
		this.#timer = setInterval(() => this.#renew(), renewMs);
		this.#timer.unref();
	}

	give(): void {
		clearInterval(this.#timer);
		give(this.#lock);
	}

	#tryTake(): boolean {
		try {
			return tryTake(this.#takeParams());
		} catch (cause) {
			throw new ClientError(ClientErrorCode.directoryInvalid, {
				cause,
				detail: {
					file: join(this.#lock.directory, lockName),
					reason: reasonOf(cause),
				},
			});
		}
	}

	#takeParams(): TakeParams {
		return {
			lock: this.#lock,
			owner: this.#owner(),
			busyReasonList: clientBusyReasonList,
		};
	}

	#owner(): ClientLockOwner {
		return {
			token: this.#lock.token,
			pid: process.pid,
			visible_at: Date.now() + windowMs,
		};
	}

	#renew(): void {
		if (lockTokenOf(this.#lock.directory) !== this.#lock.token) {
			this.#lose();
			return;
		}
		this.#write();
		if (lockTokenOf(this.#lock.directory) !== this.#lock.token) {
			this.#lose();
		}
	}

	#write(): void {
		const draft = join(
			this.#lock.directory,
			lockName,
			`${ownerFile}-draft-${randomUUID()}`,
		);
		try {
			writeFileSync(draft, JSON.stringify(this.#owner()));
			renameSync(draft, ownerPathOf(this.#lock.directory));
		} catch {
			rmSync(draft, { force: true });
		}
	}

	#lose(): void {
		if (this.#isLost) {
			return;
		}
		this.#isLost = true;
		clearInterval(this.#timer);
		const owner = looseOwnerOf(this.#lock.directory);
		this.#params.lose(
			new ClientError(ClientErrorCode.lockLost, {
				detail: owner === undefined ? {} : { pid: owner.pid },
			}),
		);
	}
}
