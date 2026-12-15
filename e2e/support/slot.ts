import {
	mkdirSync,
	readFileSync,
	rmSync,
	statSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

export const hangLimit = 1_800_000;
export const waitStep = 50;
const slotLimit = 8;
const slotRoot = join(tmpdir(), "kanthord-agent-slot");
const slotOwnerFile = "pid";

const isAlive = (pid: number): boolean => {
	try {
		process.kill(pid, 0);
		return true;
	} catch {
		return false;
	}
};

const ownerOf = (slot: string): number => {
	try {
		return Number(readFileSync(join(slot, slotOwnerFile), "utf8"));
	} catch {
		return Number.NaN;
	}
};

const takeSlot = (slot: string): boolean => {
	const owner = ownerOf(slot);
	if (Number.isInteger(owner) && owner > 0 && !isAlive(owner)) {
		rmSync(slot, { recursive: true, force: true });
	}
	try {
		mkdirSync(slot);
	} catch {
		return false;
	}
	writeFileSync(join(slot, slotOwnerFile), String(process.pid));
	return true;
};

const slotList = Array.from({ length: slotLimit }, (_, position) =>
	join(slotRoot, String(position)),
);

const holdOf = (slot: string): string => {
	try {
		return `${ownerOf(slot)}@${statSync(slot).mtimeMs}`;
	} catch {
		return "";
	}
};

class Queue {
	readonly #slotList: string[];
	#holdText = "";
	#movedAt = Date.now();

	constructor(slotList: string[]) {
		this.#slotList = slotList;
	}

	requireMoving(): void {
		const holdText = this.#slotList.map(holdOf).join(" ");
		if (holdText !== this.#holdText) {
			this.#holdText = holdText;
			this.#movedAt = Date.now();
			return;
		}
		if (Date.now() - this.#movedAt > hangLimit) {
			throw new Error(
				`no slot was given for ${hangLimit} ms, and the processes ${this.#slotList.map(ownerOf).join(", ")} hold ${this.#slotList.join(", ")}`,
			);
		}
	}
}

export const takeAgentSlot = async (): Promise<string> => {
	mkdirSync(slotRoot, { recursive: true });
	const queue = new Queue(slotList);
	let slot = slotList.find(takeSlot);
	while (slot === undefined) {
		queue.requireMoving();
		await sleep(waitStep);
		slot = slotList.find(takeSlot);
	}
	return slot;
};

const turnRoot = join(tmpdir(), "kanthord-agent-turn");

export const takeTurn = async (name: string): Promise<void> => {
	mkdirSync(turnRoot, { recursive: true });
	const turn = join(turnRoot, name);
	const queue = new Queue([turn]);
	while (!takeSlot(turn)) {
		queue.requireMoving();
		await sleep(waitStep);
	}
};

export const releaseTurn = (name: string): void => {
	const turn = join(turnRoot, name);
	if (ownerOf(turn) === process.pid) {
		rmSync(turn, { recursive: true, force: true });
	}
};
