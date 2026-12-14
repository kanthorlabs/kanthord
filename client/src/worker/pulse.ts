import { setTimeout as sleep } from "node:timers/promises";
import { withMethod } from "@kanthord/contracts/src/method.ts";
import { Limit } from "@kanthord/contracts/src/parallel.ts";
import { HEARTBEAT_GRACE_SECOND } from "@kanthord/contracts/src/v1/client.ts";
import type {
	Heartbeat,
	MissionExecution,
} from "@kanthord/contracts/src/v1/mission.ts";
import { z } from "zod";
import { HEARTBEAT_RETRY_SECOND } from "../constant.ts";

const PulseParams = z.object({
	execution: withMethod<Pick<MissionExecution, "heartbeat">>(["heartbeat"]),
	executionId: z.string(),
	alone: z.instanceof(Limit),
	periodMs: z.int().positive(),
});
export type PulseParams = z.infer<typeof PulseParams>;

const millisecondPerSecond = 1000;
const retryMs = HEARTBEAT_RETRY_SECOND * millisecondPerSecond;
const graceMs = HEARTBEAT_GRACE_SECOND * millisecondPerSecond;

export class Pulse implements AsyncIterable<Heartbeat> {
	readonly #params: PulseParams;
	readonly #ending = new AbortController();
	#answeredAt = Date.now();
	#isSilent = false;

	constructor(params: PulseParams) {
		z.parse(PulseParams, params);
		this.#params = params;
	}

	get isSilent(): boolean {
		return this.#isSilent;
	}

	end(): void {
		this.#ending.abort();
	}

	async *[Symbol.asyncIterator](): AsyncGenerator<Heartbeat> {
		let delayMs = this.#params.periodMs;
		while (await this.#wait(delayMs)) {
			using _slot = await this.#params.alone.take();
			const heartbeat = await this.#beat();
			if (heartbeat !== undefined && !this.#ending.signal.aborted) {
				yield heartbeat;
			}
			delayMs = heartbeat === undefined ? retryMs : this.#params.periodMs;
			if (heartbeat === undefined && !this.#isWithinGrace()) {
				this.#isSilent = !this.#ending.signal.aborted;
				this.end();
			}
		}
	}

	#wait(delayMs: number): Promise<boolean> {
		const signal = this.#ending.signal;
		return signal.aborted
			? Promise.resolve(false)
			: sleep(delayMs, true, { signal }).catch(() => false);
	}

	async #beat(): Promise<Heartbeat | undefined> {
		try {
			const heartbeat = await this.#params.execution.heartbeat({
				executionId: this.#params.executionId,
			});
			this.#answeredAt = Date.now();
			return heartbeat;
		} catch {
			return undefined;
		}
	}

	#isWithinGrace(): boolean {
		return Date.now() - this.#answeredAt < graceMs;
	}
}
