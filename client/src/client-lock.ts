import { randomUUID } from "node:crypto";
import { rename, rm, writeFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";
import {
	ClientError,
	ClientErrorCode,
	ClientLockOwner,
} from "@kanthord/contracts/src/v1/client.ts";
import { z } from "zod";
import { readDirectoryFile, reasonOf } from "./directory-file.ts";
import {
	breakStaleLock,
	type Givable,
	giveLock,
	type LockParams,
	lockOwnerPathOf,
	lockPathOf,
	readLockToken,
	tryTakeClientLock,
	waitShortly,
} from "./lock.ts";

const goneReason = "ENOENT";

const ignore = (): undefined => undefined;

const goneLimit = 3;

interface FreeParams {
	directory: string;
	goneCount: number;
}

const ClientLockParams = z.object({
	directory: z.string(),
	windowMs: z.int().positive(),
	renewMs: z.int().positive(),
});
export type ClientLockParams = z.infer<typeof ClientLockParams>;

export const clientLockOwnerOf = async (
	directory: string,
): Promise<ClientLockOwner | undefined> =>
	readDirectoryFile(
		lockOwnerPathOf(z.parse(z.string(), directory)),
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
			detail: { file: lockOwnerPathOf(params.directory), reason: goneReason },
		});
	}
};

export class ClientLock implements Givable {
	readonly #lock: LockParams;
	readonly #windowMs: number;
	readonly #renewMs: number;
	readonly #renewal = new AbortController();
	readonly #lost = new AbortController();
	#keeping: Promise<void> = Promise.resolve();
	#isLost = false;
	#visibleAt = 0;

	constructor(params: ClientLockParams) {
		z.parse(ClientLockParams, params);
		this.#lock = { directory: params.directory, token: randomUUID() };
		this.#windowMs = params.windowMs;
		this.#renewMs = params.renewMs;
	}

	get signal(): AbortSignal {
		return this.#lost.signal;
	}

	async take(): Promise<void> {
		let goneCount = 0;
		while (!(await this.#tryTake())) {
			const owner = await clientLockOwnerOf(this.#lock.directory);
			goneCount = owner === undefined ? goneCount + 1 : 0;
			requireFree(owner, { directory: this.#lock.directory, goneCount });
			if (owner !== undefined) {
				await breakStaleLock(owner.token, this.#lock);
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
		await giveLock(this.#lock);
	}

	async #keep(): Promise<void> {
		const signal = this.#renewal.signal;
		while (await this.#waitRenewal(signal)) {
			await this.#renew();
		}
	}

	#waitRenewal(signal: AbortSignal): Promise<boolean> {
		return sleep(this.#renewMs, true, { signal, ref: false }).catch(
			() => false,
		);
	}

	async #tryTake(): Promise<boolean> {
		const owner = this.#owner();
		this.#visibleAt = owner.visible_at;
		try {
			return await tryTakeClientLock({ lock: this.#lock, owner });
		} catch (cause) {
			throw new ClientError(ClientErrorCode.directoryInvalid, {
				cause,
				detail: {
					file: lockPathOf(this.#lock.directory),
					reason: reasonOf(cause),
				},
			});
		}
	}

	#owner(): ClientLockOwner {
		return {
			token: this.#lock.token,
			pid: process.pid,
			visible_at: Date.now() + this.#windowMs,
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
		const read = await readLockToken(this.#lock.directory);
		const isHeld = read.isRead && read.token === this.#lock.token;
		if ((read.isRead && !isHeld) || this.#isEnding()) {
			await this.#lose();
		}
		return isHeld && !this.#isLost;
	}

	#isEnding(): boolean {
		return Date.now() + this.#renewMs >= this.#visibleAt;
	}

	async #write(): Promise<void> {
		const file = lockOwnerPathOf(this.#lock.directory);
		const draft = `${file}-draft-${randomUUID()}`;
		const owner = this.#owner();
		try {
			await writeFile(draft, JSON.stringify(owner));
			await rename(draft, file);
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
		this.#lost.abort(
			new ClientError(ClientErrorCode.lockLost, {
				detail: isOther ? { pid: owner.pid } : {},
			}),
		);
	}
}
