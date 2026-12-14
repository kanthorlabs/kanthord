import type { Writable } from "node:stream";
import { withMethod } from "@kanthord/contracts/src/method.ts";
import { Message } from "@kanthord/contracts/src/v1/task.ts";
import { z } from "zod";

const MessageList = z.array(Message);
const Stream = withMethod<Writable>(["write", "end"]);

export const messageLineOf = (message: Message): string =>
	`${JSON.stringify({ text: z.parse(Message, message).text })}\n`;

export class Inbox {
	readonly #heldList: Message[] = [];
	#stream: Writable | undefined;
	#isStopped = false;

	get isWaiting(): boolean {
		return this.#heldList.length > 0;
	}

	add(messageList: Message[]): Message[] {
		z.parse(MessageList, messageList);
		this.#heldList.push(...messageList);
		return this.#write();
	}

	open(stream: Writable): Message[] {
		z.parse(Stream, stream);
		this.close();
		this.#stream = this.#isStopped ? undefined : stream;
		const writtenList = this.#write();
		if (this.#isStopped) {
			stream.end();
		}
		return writtenList;
	}

	close(): void {
		this.#stream?.end();
		this.#stream = undefined;
	}

	takeFirst(): Message | undefined {
		return this.#isStopped ? undefined : this.#heldList.shift();
	}

	stop(): Message[] {
		this.#isStopped = true;
		this.close();
		return this.#heldList.splice(0);
	}

	#write(): Message[] {
		const stream = this.#stream;
		if (stream === undefined || stream.writableEnded) {
			return [];
		}
		const writtenList = this.#heldList.splice(0);
		for (const message of writtenList) {
			stream.write(messageLineOf(message));
		}
		return writtenList;
	}
}
