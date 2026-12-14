import { availableParallelism } from "node:os";

interface LimitState {
	size: number;
	runningCount: number;
	waitingList: PromiseWithResolvers<void>[];
}

const give = (state: LimitState): void => {
	const next = state.waitingList.shift();
	if (next === undefined) {
		state.runningCount -= 1;
		return;
	}
	next.resolve();
};

class Slot implements Disposable {
	readonly #state: LimitState;
	#isGiven = false;

	constructor(state: LimitState) {
		this.#state = state;
	}

	[Symbol.dispose](): void {
		if (this.#isGiven) {
			return;
		}
		this.#isGiven = true;
		give(this.#state);
	}
}

export class ProcessLimit {
	readonly #state: LimitState;

	constructor(size: number = availableParallelism()) {
		this.#state = { size, runningCount: 0, waitingList: [] };
	}

	async take(): Promise<Disposable> {
		const state = this.#state;
		if (state.runningCount < state.size) {
			state.runningCount += 1;
			return new Slot(state);
		}
		const wait = Promise.withResolvers<void>();
		state.waitingList.push(wait);
		await wait.promise;
		return new Slot(state);
	}

	async run<Result>(work: () => Promise<Result>): Promise<Result> {
		using _slot = await this.take();
		return await work();
	}
}
