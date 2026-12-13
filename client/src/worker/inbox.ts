import type { Writable } from "node:stream";
import { functionOf, withMethod } from "@kanthord/contracts/src/method.ts";
import { Message } from "@kanthord/contracts/src/v1/task.ts";
import { z } from "zod";

export type Keep = (message: Message) => void;

const InboxParams = z.object({
	keep: functionOf<Keep>(),
});
export type InboxParams = z.infer<typeof InboxParams>;

const MessageList = z.array(Message);
const Stream = withMethod<Writable>(["write", "end"]);

export const messageLineOf = (message: Message): string =>
	`${JSON.stringify({ text: z.parse(Message, message).text })}\n`;

export class Inbox {
	readonly #params: InboxParams;
	readonly #heldList: Message[] = [];
	#stream: Writable | undefined;
	#isStopped = false;

	constructor(params: InboxParams) {
		z.parse(InboxParams, params);
		this.#params = params;
	}

	get isWaiting(): boolean {
		return this.#heldList.length > 0;
	}

	add(messageList: Message[]): void {
		z.parse(MessageList, messageList);
		this.#heldList.push(...messageList);
		this.#write();
	}

	open(stream: Writable): void {
		z.parse(Stream, stream);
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
