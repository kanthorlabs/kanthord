import type { Readable } from "node:stream";
import { functionOf } from "@kanthord/contracts/src/method.ts";
import {
	AgentError,
	ErrorCode,
	MessageLine,
	messageLineByteLimit,
} from "@kanthord/contracts/src/v1/agent.ts";
import { z } from "zod";

type Send = (text: string) => void;

interface LineReader {
	partList: Buffer[];
	size: number;
	lastByte: number | undefined;
	line: number;
	send: Send;
}

const lineFeed = 0x0a;
const carriageReturn = 0x0d;
const decoder = new TextDecoder("utf-8", { fatal: true });

const malformed = (reader: LineReader, cause?: unknown): AgentError =>
	new AgentError(ErrorCode.messageMalformed, {
		cause,
		detail: { line: reader.line },
	});

const decodedOf = (reader: LineReader, content: Buffer): string => {
	try {
		return decoder.decode(content);
	} catch (cause) {
		throw malformed(reader, cause);
	}
};

const parsedOf = (reader: LineReader, text: string): unknown => {
	try {
		return JSON.parse(text);
	} catch (cause) {
		throw malformed(reader, cause);
	}
};

const takeLine = (reader: LineReader): void => {
	const content = Buffer.concat(reader.partList);
	reader.partList = [];
	reader.size = 0;
	reader.lastByte = undefined;
	reader.line += 1;
	const text = decodedOf(reader, content);
	if (text.trim() === "") {
		return;
	}
	const result = MessageLine.safeParse(parsedOf(reader, text));
	if (!result.success) {
		throw malformed(reader, result.error);
	}
	reader.send(result.data.text);
};

const contentSizeOf = (reader: LineReader): number =>
	reader.lastByte === carriageReturn ? reader.size - 1 : reader.size;

const addPart = (reader: LineReader, part: Buffer): void => {
	reader.partList.push(part);
	reader.size += part.length;
	reader.lastByte = part.at(-1) ?? reader.lastByte;
	if (contentSizeOf(reader) > messageLineByteLimit) {
		throw new AgentError(ErrorCode.messageTooLarge, {
			detail: { line: reader.line + 1, limit: messageLineByteLimit },
		});
	}
};

const takeChunk = (reader: LineReader, chunk: Buffer): void => {
	let rest = chunk;
	let end = rest.indexOf(lineFeed);
	while (end !== -1) {
		addPart(reader, rest.subarray(0, end));
		takeLine(reader);
		rest = rest.subarray(end + 1);
		end = rest.indexOf(lineFeed);
	}
	addPart(reader, rest);
};

const Stream = z.custom<Readable>(
	(value) =>
		typeof value === "object" &&
		value !== null &&
		Symbol.asyncIterator in value,
);
const Send = functionOf<Send>();

export const readMessage = async (
	stream: Readable,
	send: Send,
): Promise<void> => {
	const input = z.parse(Stream, stream);
	const reader: LineReader = {
		partList: [],
		size: 0,
		lastByte: undefined,
		line: 0,
		send: z.parse(Send, send),
	};
	for await (const chunk of input) {
		takeChunk(reader, Buffer.from(chunk));
	}
	if (reader.size > 0) {
		takeLine(reader);
	}
};
