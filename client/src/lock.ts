import { randomUUID } from "node:crypto";
import {
	chmod,
	lstat,
	mkdir,
	rename,
	rm,
	stat,
	writeFile,
} from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { functionOf } from "@kanthord/contracts/src/method.ts";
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
import {
	readDirectoryFile,
	readDirectoryText,
	reasonOf,
	requireFileGone,
} from "./directory-file.ts";

const lockName = ".lock";
const ownerFile = "owner.json";
const millisecondPerSecond = 1000;
const nanosecondPerMillisecond = 1_000_000n;
const movedMode = 0o700;
const waitStep = 5;
const waitSpread = 10;
const busyReasonList = ["EEXIST", "ENOTEMPTY", "EISDIR"];
const clientBusyReasonList = [...busyReasonList, "ENOTDIR"];
const goneReason = "ENOENT";
const goneLimit = 3;
const giveReadLimit = 5;
const giveRetryMs = 20;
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

export interface LockTokenRead {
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

const ClientLockParams = z.object({
	directory: z.string(),
	lose: functionOf<(error: ClientError) => void>(),
});
export type ClientLockParams = z.infer<typeof ClientLockParams>;

const Use = functionOf<() => Promise<unknown>>();

const Give = functionOf<() => Promise<void>>();

export interface Held<Result> {
	result: Result;
	left: unknown;
}

const HeldShape = z.object({ result: z.unknown(), left: z.unknown() });

const ignore = (): undefined => undefined;

const errorOf = (error: unknown): unknown => error;

const ownerPathOf = (directory: string): string =>
	join(directory, lockName, ownerFile);

const ownerOfText = (text: string): Owner | undefined => {
	try {
		return Owner.parse(JSON.parse(text));
	} catch {
		return undefined;
	}
};

const ownerOf = async (directory: string): Promise<Owner | undefined> => {
	const text = await readDirectoryText(ownerPathOf(directory));
	return text === undefined ? undefined : ownerOfText(text);
};

const readOwner = async (directory: string): Promise<OwnerRead> => {
	try {
		return { isRead: true, owner: await ownerOf(directory) };
	} catch {
		return { isRead: false, owner: undefined };
	}
};

const identityOf = async (
	directory: string,
): Promise<OwnerIdentity | undefined> => {
	const file = ownerPathOf(directory);
	try {
		const status = await stat(file, { bigint: true });
		return { inode: status.ino, modifiedNanosecond: status.mtimeNs };
	} catch (cause) {
		return requireFileGone(file, cause);
	}
};

const isSameIdentity = (
	identity: OwnerIdentity,
	other: OwnerIdentity | undefined,
): boolean =>
	other !== undefined &&
	other.inode === identity.inode &&
	other.modifiedNanosecond === identity.modifiedNanosecond;

const tokenOfText = (text: string): string | undefined => {
	try {
		return Token.parse(JSON.parse(text)).token;
	} catch {
		return undefined;
	}
};

const lockTokenOf = async (directory: string): Promise<string | undefined> => {
	const text = await readDirectoryText(ownerPathOf(directory));
	return text === undefined ? undefined : tokenOfText(text);
};

const tokenReadOf = async (directory: string): Promise<LockTokenRead> => {
	try {
		return { isRead: true, token: await lockTokenOf(directory) };
	} catch {
		return { isRead: false, token: undefined };
	}
};

export const readLockToken = (path: string): Promise<LockTokenRead> =>
	tokenReadOf(z.parse(z.string(), path));

const requireBusy = (error: unknown, reasonList: string[]): boolean => {
	if (!reasonList.includes(reasonOf(error))) {
		throw error;
	}
	return false;
};

const renameDraft = async (
	draft: string,
	params: TakeParams,
): Promise<boolean> => {
	try {
		await rename(draft, join(params.lock.directory, lockName));
		return true;
	} catch (error) {
		await rm(draft, { recursive: true, force: true });
		return requireBusy(error, params.busyReasonList);
	}
};

const tryTake = async (params: TakeParams): Promise<boolean> => {
	const draft = join(
		params.lock.directory,
		`${lockName}-draft-${params.lock.token}`,
	);
	await mkdir(draft);
	await writeFile(join(draft, ownerFile), JSON.stringify(params.owner));
	return renameDraft(draft, params);
};

const isStale = (owner: Owner): boolean => Date.now() - owner.at > staleAgeMs;

const isOld = (identity: OwnerIdentity): boolean =>
	Date.now() - Number(identity.modifiedNanosecond / nanosecondPerMillisecond) >
	staleAgeMs;

const tokenStaleOf = (token: string): StaleLock => ({
	key: token,
	token,
	identity: undefined,
});

const unreadStaleOf = async (
	directory: string,
): Promise<StaleLock | undefined> => {
	const identity = await identityOf(directory);
	if (identity === undefined || !isOld(identity)) {
		return undefined;
	}
	return {
		key: `${identity.inode}-${identity.modifiedNanosecond}`,
		token: undefined,
		identity,
	};
};

const staleOf = async (directory: string): Promise<StaleLock | undefined> => {
	const read = await readOwner(directory);
	if (!read.isRead) {
		return unreadStaleOf(directory);
	}
	return read.owner !== undefined && isStale(read.owner)
		? tokenStaleOf(read.owner.token)
		: undefined;
};

const isStill = async (
	stale: StaleLock,
	directory: string,
): Promise<boolean> => {
	if (stale.identity === undefined) {
		return (await tokenReadOf(directory)).token === stale.token;
	}
	return isSameIdentity(stale.identity, await identityOf(directory));
};

const requireGone = (error: unknown): void => {
	if (reasonOf(error) !== goneReason) {
		throw error;
	}
};

const openMoved = async (away: string): Promise<void> => {
	const status = await lstat(away).catch(ignore);
	if (status?.isDirectory()) {
		await chmod(away, movedMode).catch(ignore);
	}
};

const removeAway = async (path: string, away: string): Promise<void> => {
	try {
		await rename(path, away);
	} catch (error) {
		requireGone(error);
		return;
	}
	await openMoved(away);
	await rm(away, { recursive: true, force: true });
};

const removeStale = async (
	stale: StaleLock,
	params: LockParams,
): Promise<void> => {
	if (!(await isStill(stale, params.directory))) {
		return;
	}
	await removeAway(
		join(params.directory, lockName),
		join(params.directory, `${lockName}-dead-${params.token}`),
	);
};

const ageMsOf = async (path: string): Promise<number> => {
	try {
		return Date.now() - (await stat(path)).mtimeMs;
	} catch {
		return 0;
	}
};

const removeDeadBreaker = async (
	breaker: string,
	params: LockParams,
): Promise<void> => {
	if ((await ageMsOf(breaker)) > staleAgeMs) {
		await removeAway(breaker, `${breaker}-dead-${params.token}`);
	}
};

const makeBreaker = async (
	breaker: string,
	params: LockParams,
): Promise<boolean> => {
	try {
		await mkdir(breaker);
		return true;
	} catch {
		await removeDeadBreaker(breaker, params);
		return false;
	}
};

const breakStale = async (
	stale: StaleLock,
	params: LockParams,
): Promise<void> => {
	const breaker = join(params.directory, `${lockName}-break-${stale.key}`);
	if (!(await makeBreaker(breaker, params))) {
		return;
	}
	try {
		await removeStale(stale, params);
	} finally {
		await rm(breaker, { recursive: true, force: true });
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
	while (!(await tryTake(taskTakeOf(params)))) {
		const stale = await staleOf(params.directory);
		if (stale !== undefined) {
			await breakStale(stale, params);
		}
		await waitShortly();
	}
};

const givenTokenOf = async (directory: string): Promise<string | undefined> => {
	for (let attempt = 1; attempt < giveReadLimit; attempt += 1) {
		const read = await tokenReadOf(directory);
		if (read.isRead) {
			return read.token;
		}
		await sleep(giveRetryMs);
	}
	return lockTokenOf(directory);
};

const give = async (params: LockParams): Promise<void> => {
	if ((await givenTokenOf(params.directory)) !== params.token) {
		return;
	}
	await removeAway(
		join(params.directory, lockName),
		join(params.directory, `${lockName}-released-${params.token}`),
	);
};

const heldOf = async <Result>(
	use: () => Promise<Result>,
	giveUsed: () => Promise<void>,
): Promise<Held<Result>> => {
	let result: Result;
	try {
		result = await use();
	} catch (error) {
		await giveUsed().catch(ignore);
		throw error;
	}
	const left = await giveUsed().then(ignore, errorOf);
	return { result, left };
};

export const useThenGive = async <Result>(
	use: () => Promise<Result>,
	giveUsed: () => Promise<void>,
): Promise<Held<Result>> => {
	z.parse(Use, use);
	z.parse(Give, giveUsed);
	return heldOf(use, giveUsed);
};

export const requireGiven = <Result>(held: Held<Result>): Result => {
	z.parse(HeldShape, held);
	if (held.left !== undefined) {
		throw held.left;
	}
	return held.result;
};

export const withLock = async <Result>(
	directory: string,
	use: () => Promise<Result>,
): Promise<Held<Result>> => {
	const lock = {
		directory: z.parse(z.string(), directory),
		token: randomUUID(),
	};
	z.parse(Use, use);
	await take(lock);
	return heldOf(use, () => give(lock));
};

export const clientLockOwnerOf = async (
	directory: string,
): Promise<ClientLockOwner | undefined> =>
	readDirectoryFile(
		ownerPathOf(z.parse(z.string(), directory)),
		ClientLockOwner,
	);

export const isLockStale = (owner: ClientLockOwner): boolean =>
	Date.now() > z.parse(ClientLockOwner, owner).visible_at;

const looseOwnerOf = async (
	directory: string,
): Promise<ClientLockOwner | undefined> => {
	try {
		return await clientLockOwnerOf(directory);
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
	readonly #renewal = new AbortController();
	#keeping: Promise<void> = Promise.resolve();
	#isLost = false;
	#visibleAt = 0;

	constructor(params: ClientLockParams) {
		z.parse(ClientLockParams, params);
		this.#params = params;
		this.#lock = { directory: params.directory, token: randomUUID() };
	}

	async take(): Promise<void> {
		let goneCount = 0;
		while (!(await this.#tryTake())) {
			const owner = await clientLockOwnerOf(this.#lock.directory);
			goneCount = owner === undefined ? goneCount + 1 : 0;
			requireFree(owner, { directory: this.#lock.directory, goneCount });
			if (owner !== undefined) {
				await breakStale(tokenStaleOf(owner.token), this.#lock);
			}
			await waitShortly();
		}
		this.#keeping = this.#keep();
	}

	async give(): Promise<void> {
		this.#renewal.abort();
		await this.#keeping;
		if (this.#isLost) {
			return;
		}
		await give(this.#lock);
	}

	async #keep(): Promise<void> {
		const signal = this.#renewal.signal;
		while (await this.#waitRenewal(signal)) {
			await this.#renew();
		}
	}

	#waitRenewal(signal: AbortSignal): Promise<boolean> {
		return sleep(renewMs, true, { signal, ref: false }).catch(() => false);
	}

	async #tryTake(): Promise<boolean> {
		const owner = this.#owner();
		this.#visibleAt = owner.visible_at;
		try {
			return await tryTake({
				lock: this.#lock,
				owner,
				busyReasonList: clientBusyReasonList,
			});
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

	#owner(): ClientLockOwner {
		return {
			token: this.#lock.token,
			pid: process.pid,
			visible_at: Date.now() + windowMs,
		};
	}

	async #renew(): Promise<void> {
		if (!(await this.#check())) {
			return;
		}
		await this.#write();
		await this.#check();
	}

	async #check(): Promise<boolean> {
		const read = await tokenReadOf(this.#lock.directory);
		const isHeld = read.isRead && read.token === this.#lock.token;
		if ((read.isRead && !isHeld) || this.#isEnding()) {
			await this.#lose();
		}
		return isHeld && !this.#isLost;
	}

	#isEnding(): boolean {
		return Date.now() + renewMs >= this.#visibleAt;
	}

	async #write(): Promise<void> {
		const draft = join(
			this.#lock.directory,
			lockName,
			`${ownerFile}-draft-${randomUUID()}`,
		);
		const owner = this.#owner();
		try {
			await writeFile(draft, JSON.stringify(owner));
			await rename(draft, ownerPathOf(this.#lock.directory));
			this.#visibleAt = owner.visible_at;
		} catch {
			await rm(draft, { force: true }).catch(ignore);
		}
	}

	async #lose(): Promise<void> {
		if (this.#isLost) {
			return;
		}
		this.#isLost = true;
		this.#renewal.abort();
		const owner = await looseOwnerOf(this.#lock.directory);
		const isOther = owner !== undefined && owner.token !== this.#lock.token;
		this.#params.lose(
			new ClientError(ClientErrorCode.lockLost, {
				detail: isOther ? { pid: owner.pid } : {},
			}),
		);
	}
}
