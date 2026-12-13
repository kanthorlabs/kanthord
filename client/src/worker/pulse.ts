import { functionOf, withMethod } from "@kanthord/contracts/src/method.ts";
import type {
	Heartbeat,
	MissionExecution,
} from "@kanthord/contracts/src/v1/mission.ts";
import { z } from "zod";
import {
	HEARTBEAT_GRACE_SECOND,
	HEARTBEAT_PERIOD_SECOND,
	HEARTBEAT_RETRY_SECOND,
} from "../constant.ts";

const PulseParams = z.object({
	execution: withMethod<Pick<MissionExecution, "heartbeat">>(["heartbeat"]),
	executionId: z.string(),
	answer: functionOf<(heartbeat: Heartbeat) => void>(),
	silence: functionOf<() => void>(),
});
export type PulseParams = z.infer<typeof PulseParams>;

const millisecondPerSecond = 1000;
const periodMs = HEARTBEAT_PERIOD_SECOND * millisecondPerSecond;
const retryMs = HEARTBEAT_RETRY_SECOND * millisecondPerSecond;
const graceMs = HEARTBEAT_GRACE_SECOND * millisecondPerSecond;

export class Pulse {
	readonly #params: PulseParams;
	#answeredAt = Date.now();
	#timer: NodeJS.Timeout | undefined;
	#isEnded = false;

	constructor(params: PulseParams) {
		z.parse(PulseParams, params);
		this.#params = params;
	}

	start(): void {
		this.#schedule(periodMs);
	}

	end(): void {
		this.#isEnded = true;
		clearTimeout(this.#timer);
	}

	#schedule(delayMs: number): void {
		if (this.#isEnded) {
			return;
		}
		this.#timer = setTimeout(() => this.#beat(), delayMs);
	}

	async #beat(): Promise<void> {
		try {
			const heartbeat = await this.#params.execution.heartbeat({
				executionId: this.#params.executionId,
			});
			this.#answeredAt = Date.now();
			this.#answer(heartbeat);
		} catch {
			this.#retry();
		}
	}

	#answer(heartbeat: Heartbeat): void {
		if (this.#isEnded) {
			return;
		}
		this.#params.answer(heartbeat);
		this.#schedule(periodMs);
	}

	#retry(): void {
		if (this.#isEnded) {
			return;
		}
		if (Date.now() - this.#answeredAt < graceMs) {
			this.#schedule(retryMs);
			return;
		}
		this.end();
		this.#params.silence();
	}
}
