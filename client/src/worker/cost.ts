import {
	MissionError,
	MissionErrorCode,
} from "@kanthord/contracts/src/v1/mission.ts";
import { z } from "zod";
import { lineCostOf } from "../measurement.ts";
import type { LineReader } from "./settle.ts";

export class CostLimit implements LineReader {
	readonly #limit: number;
	readonly #reached = Promise.withResolvers<MissionError>();
	#cost = 0;
	#isReached = false;

	constructor(limit: number) {
		this.#limit = z.parse(z.number().positive(), limit);
	}

	get reached(): Promise<MissionError> {
		return this.#reached.promise;
	}

	read(line: string): void {
		this.#cost += lineCostOf(z.parse(z.string(), line));
		if (this.#isReached || this.#cost < this.#limit) {
			return;
		}
		this.#isReached = true;
		this.#reached.resolve(
			new MissionError(MissionErrorCode.executionLimitCost, {
				detail: { limit: this.#limit, cost: this.#cost },
			}),
		);
	}
}
