import { z } from "zod";

export const PARALLEL_LIMIT = 32;

interface LimitState {
	size: number;
	takenCount: number;
	waitList: PromiseWithResolvers<void>[];
}

const Size = z.int().positive();
const State = z.custom<LimitState>(
	(value) => typeof value === "object" && value !== null,
);

const give = (state: LimitState): void => {
	const next = state.waitList.shift();
	if (next === undefined) {
		state.takenCount -= 1;
		return;
	}
	next.resolve();
};

class Slot implements Disposable {
	readonly #state: LimitState;
	#isGiven = false;

	constructor(state: LimitState) {
		this.#state = z.parse(State, state);
	}

	[Symbol.dispose](): void {
		if (this.#isGiven) {
			return;
		}
		this.#isGiven = true;
		give(this.#state);
	}
}

export class Limit {
	readonly #state: LimitState;

	constructor(size: number = PARALLEL_LIMIT) {
		this.#state = { size: z.parse(Size, size), takenCount: 0, waitList: [] };
	}

	async take(): Promise<Disposable> {
		const state = this.#state;
		if (state.takenCount < state.size) {
			state.takenCount += 1;
			return new Slot(state);
		}
		const wait = Promise.withResolvers<void>();
		state.waitList.push(wait);
		await wait.promise;
		return new Slot(state);
	}
}
