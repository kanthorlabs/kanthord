import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import { TextList } from "@kanthord/contracts/src/text.ts";
import type { CommandOutput } from "@kanthord/contracts/src/v1/platform.ts";
import { z } from "zod";
import {
	COMMAND_OUTPUT_LIMIT_BYTE,
	CONNECT_PAUSE_MILLISECOND_LIST,
} from "./constant.ts";
import { type Attempt, isUnconnected } from "./podman.ts";

const Chunk = z.instanceof(Buffer);

export interface ExecResult extends CommandOutput {
	isMissing: boolean;
}

class StreamTail {
	readonly #chunkList: Buffer[] = [];
	#keptByteCount = 0;
	#totalByteCount = 0;

	add(chunk: Buffer): void {
		this.#chunkList.push(z.parse(Chunk, chunk));
		this.#keptByteCount += chunk.length;
		this.#totalByteCount += chunk.length;
		let first = this.#chunkList[0];
		while (
			first !== undefined &&
			this.#keptByteCount - first.length >= COMMAND_OUTPUT_LIMIT_BYTE
		) {
			this.#chunkList.shift();
			this.#keptByteCount -= first.length;
			first = this.#chunkList[0];
		}
	}

	text(): string {
		return Buffer.concat(this.#chunkList)
			.subarray(-COMMAND_OUTPUT_LIMIT_BYTE)
			.toString("utf8");
	}

	cutByteCount(): number {
		return Math.max(this.#totalByteCount - COMMAND_OUTPUT_LIMIT_BYTE, 0);
	}
}

interface TailPair {
	start: number;
	stdout: StreamTail;
	stderr: StreamTail;
}

interface ResultParams {
	exitCode: number;
	isMissing: boolean;
}

const missingReason = "ENOENT";
const failedExitCode = -1;

const resultOf = (pair: TailPair, params: ResultParams): ExecResult => ({
	exitCode: params.exitCode,
	stdout: pair.stdout.text(),
	stderr: pair.stderr.text(),
	cutByteCount: pair.stdout.cutByteCount() + pair.stderr.cutByteCount(),
	durationMs: Math.round(performance.now() - pair.start),
	isMissing: params.isMissing,
});

const execOnce = (input: string[]): Promise<ExecResult> =>
	new Promise((settle) => {
		const pair = {
			start: performance.now(),
			stdout: new StreamTail(),
			stderr: new StreamTail(),
		};
		const child = spawn("podman", input, {
			stdio: ["ignore", "pipe", "pipe"],
			detached: true,
		});
		child.stdout.on("data", (chunk: Buffer) => pair.stdout.add(chunk));
		child.stderr.on("data", (chunk: Buffer) => pair.stderr.add(chunk));
		child.on("error", (error: NodeJS.ErrnoException) =>
			settle(
				resultOf(pair, {
					exitCode: failedExitCode,
					isMissing: error.code === missingReason,
				}),
			),
		);
		child.on("close", (status) =>
			settle(
				resultOf(pair, {
					exitCode: status ?? failedExitCode,
					isMissing: false,
				}),
			),
		);
	});

const attemptOf = (result: ExecResult): Attempt => ({
	status: result.exitCode,
	stderr: result.stderr,
	hasOutput: result.stdout !== "",
});

export const execTail = async (argumentList: string[]): Promise<ExecResult> => {
	const input = z.parse(TextList, argumentList);
	let result = await execOnce(input);
	for (const pause of CONNECT_PAUSE_MILLISECOND_LIST) {
		if (!isUnconnected(attemptOf(result))) {
			return result;
		}
		await sleep(pause);
		result = await execOnce(input);
	}
	return result;
};
