import { availableParallelism } from "node:os";

export class ProcessLimit {
	readonly #size: number;
	readonly #waitingList: (() => void)[] = [];
	#runningCount = 0;

	constructor(size: number = availableParallelism()) {
		this.#size = size;
	}

	async run<Result>(work: () => Promise<Result>): Promise<Result> {
		await this.#take();
		try {
			return await work();
		} finally {
			this.#give();
		}
	}

	async #take(): Promise<void> {
		if (this.#runningCount < this.#size) {
			this.#runningCount += 1;
			return;
		}
		await new Promise<void>((settle) => {
			this.#waitingList.push(settle);
		});
	}

	#give(): void {
		const next = this.#waitingList.shift();
		if (next === undefined) {
			this.#runningCount -= 1;
			return;
		}
		next();
	}
}
