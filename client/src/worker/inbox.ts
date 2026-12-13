import type { Writable } from "node:stream";
import type { Message } from "@kanthord/contracts/src/v1/task.ts";

export type Keep = (message: Message) => void;

export interface InboxParams {
	keep: Keep;
}

export const messageLineOf = (message: Message): string =>
	`${JSON.stringify({ text: message.text })}\n`;

export class Inbox {
	readonly #params: InboxParams;
	readonly #heldList: Message[] = [];
	#stream: Writable | undefined;
	#isStopped = false;

	constructor(params: InboxParams) {
		this.#params = params;
	}

	get isWaiting(): boolean {
		return this.#heldList.length > 0;
	}

	add(messageList: Message[]): void {
		this.#heldList.push(...messageList);
		this.#write();
	}

	open(stream: Writable): void {
		this.close();
		this.#stream = this.#isStopped ? undefined : stream;
		this.#write();
		if (this.#isStopped) {
			stream.end();
		}
	}

	close(): void {
		this.#stream?.end();
		this.#stream = undefined;
	}

	takeFirst(): Message | undefined {
		const message = this.#isStopped ? undefined : this.#heldList.shift();
		if (message !== undefined) {
			this.#params.keep(message);
		}
		return message;
	}

	stop(): Message[] {
		this.#isStopped = true;
		this.close();
		return this.#heldList.splice(0);
	}

	#write(): void {
		const stream = this.#stream;
		if (stream === undefined || stream.writableEnded) {
			return;
		}
		for (const message of this.#heldList.splice(0)) {
			stream.write(messageLineOf(message));
			this.#params.keep(message);
		}
	}
}
