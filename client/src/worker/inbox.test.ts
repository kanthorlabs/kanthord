import assert from "node:assert/strict";
import { PassThrough } from "node:stream";
import { test } from "node:test";
import type { Message } from "@kanthord/contracts/src/v1/task.ts";
import { Inbox } from "./inbox.ts";

const executionId = "execution_01M9AJMSG0Q3V5X7Z9B1D3F5H1";

const messageOf = (position: number): Message => ({
	id: `message_01M9AJMSG0Q3V5X7Z9B1D3F5${String(position).padStart(2, "0")}`,
	execution_id: executionId,
	text: `message ${position}`,
	created_at: position,
});

const openOf = (inbox: Inbox, keptList: string[]): PassThrough => {
	const stream = new PassThrough({ encoding: "utf8" });
	keptList.push(...inbox.open(stream).map((message) => message.text));
	return stream;
};

const keptTextListOf = (messageList: Message[]): string[] =>
	messageList.map((message) => message.text);

const textListOf = (stream: PassThrough): string[] =>
	String(stream.read() ?? "")
		.split("\n")
		.filter((line) => line !== "")
		.map((line) => JSON.parse(line).text);

test("happy case: a message that the heartbeat took before the first run is written first into the stream of that run, and kept", () => {
	const keptList: string[] = [];
	const inbox = new Inbox();
	keptList.push(...keptTextListOf(inbox.add([messageOf(1)])));
	assert.equal(inbox.isWaiting, true);
	assert.deepEqual(keptList, []);
	const opened = openOf(inbox, keptList);
	assert.deepEqual(textListOf(opened), ["message 1"]);
	assert.deepEqual(keptList, ["message 1"]);
	assert.equal(inbox.isWaiting, false);
});

test("edge case: a message after the settle waits for the next run of the send-back, and a round takes the first one as its prompt", () => {
	const keptList: string[] = [];
	const inbox = new Inbox();
	const first = openOf(inbox, keptList);
	keptList.push(...keptTextListOf(inbox.add([messageOf(1)])));
	assert.deepEqual(textListOf(first), ["message 1"]);
	inbox.close();
	assert.equal(first.writableEnded, true);
	keptList.push(...keptTextListOf(inbox.add([messageOf(2), messageOf(3)])));
	assert.equal(inbox.isWaiting, true);
	assert.deepEqual(keptList, ["message 1"]);
	const sendBack = openOf(inbox, keptList);
	assert.deepEqual(textListOf(sendBack), ["message 2", "message 3"]);
	inbox.close();
	keptList.push(...keptTextListOf(inbox.add([messageOf(4), messageOf(5)])));
	const taken = inbox.takeFirst();
	keptList.push(...keptTextListOf(taken === undefined ? [] : [taken]));
	assert.equal(taken?.text, "message 4");
	const round = openOf(inbox, keptList);
	assert.deepEqual(textListOf(round), ["message 5"]);
	assert.deepEqual(keptList, [
		"message 1",
		"message 2",
		"message 3",
		"message 4",
		"message 5",
	]);
	inbox.close();
	keptList.push(...keptTextListOf(inbox.add([messageOf(6)])));
	assert.deepEqual(
		inbox.stop().map((message) => message.text),
		["message 6"],
	);
	keptList.push(...keptTextListOf(inbox.add([messageOf(7)])));
	const stopped = openOf(inbox, keptList);
	assert.equal(stopped.writableEnded, true);
	assert.deepEqual(textListOf(stopped), []);
	assert.equal(inbox.takeFirst(), undefined);
	assert.equal(keptList.length, 5);
});
