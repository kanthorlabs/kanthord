import { readFileSync } from "node:fs";
import { z } from "zod";
import {
	type AgentProcess,
	podman,
	type Run,
	sessionEntryPath,
	Wait,
} from "./agent.ts";
import type { Sandbox } from "./sandbox.ts";

export interface ContentBlock {
	type: string;
	text?: string;
	id?: string;
	input?: Record<string, unknown>;
	tool_use_id?: string;
	is_error?: boolean;
	content?: unknown;
}

export interface Message {
	role: string;
	content: string | ContentBlock[];
}

export interface Request {
	system: unknown;
	messageList: Message[];
	toolNameList: string[];
}

interface ToolDeclaration {
	name: string;
}

const messageKey = "messages";
const toolKey = "tools";

const requestOf = (line: string): Request => {
	const body: Record<string, unknown> = JSON.parse(line);
	const messageList = body[messageKey];
	const toolList: ToolDeclaration[] = Array.isArray(body[toolKey])
		? body[toolKey]
		: [];
	return {
		system: body.system,
		messageList: Array.isArray(messageList) ? messageList : [],
		toolNameList: toolList.map((tool) => tool.name),
	};
};

export const completeLineListOf = (text: string): string[] =>
	text
		.slice(0, text.lastIndexOf("\n") + 1)
		.split("\n")
		.filter((line) => line !== "");

export const requestListOf = (sandbox: Sandbox): Request[] =>
	completeLineListOf(readFileSync(sandbox.log, "utf8")).map(requestOf);

export const systemTextOf = (request: Request | undefined): string =>
	JSON.stringify(request?.system ?? "");

export const toolResultOf = (
	request: Request | undefined,
	toolUseId: string,
): ContentBlock | undefined =>
	(request?.messageList ?? [])
		.flatMap((message) =>
			typeof message.content === "string" ? [] : message.content,
		)
		.find(
			(block) =>
				block.type === "tool_result" && block.tool_use_id === toolUseId,
		);

export const errorLineOf = (run: Run): string =>
	run.stderr
		.split("\n")
		.filter((line) => line.startsWith("error."))
		.join("\n");

export const totalTokenKey = "totalTokens";

export const Usage = z.looseObject({
	input: z.int(),
	output: z.int(),
	cacheRead: z.int(),
	cacheWrite: z.int(),
	[totalTokenKey]: z.int(),
	cost: z.looseObject({ total: z.number() }),
});

const EventContentBlock = z.looseObject({
	type: z.string(),
	text: z.string().optional(),
});

const EventMessage = z.looseObject({
	role: z.string(),
	content: z.union([z.string(), z.array(EventContentBlock)]),
	usage: Usage.optional(),
	stopReason: z.string().optional(),
});

export const SessionHeader = z.looseObject({
	type: z.literal("session"),
	version: z.int(),
	id: z.string().min(1),
	timestamp: z.string().min(1),
	cwd: z.literal("/work"),
});

export const Event = z.looseObject({
	type: z.string(),
	message: EventMessage.optional(),
	toolCallId: z.string().optional(),
	toolName: z.string().optional(),
	isError: z.boolean().optional(),
	durationMs: z.number().optional(),
	aborted: z.boolean().optional(),
	partialResult: z.unknown().optional(),
});

export type Event = z.infer<typeof Event>;

export const eventListOf = (stdout: string): Event[] => {
	if (!stdout.endsWith("\n")) {
		throw new Error("the last event line does not end with a line feed");
	}
	return stdout
		.slice(0, -1)
		.split("\n")
		.map((line) => Event.parse(JSON.parse(line)));
};

export const typeListOf = (eventList: Event[], type: string): Event[] =>
	eventList.filter((event) => event.type === type);

const completeEventListOf = (stdout: string): Event[] =>
	completeLineListOf(stdout).map((line) => Event.parse(JSON.parse(line)));

export interface EventParams {
	count?: number;
}

export const waitForEvent = async (
	agentProcess: AgentProcess,
	type: string,
	params: EventParams = {},
): Promise<void> => {
	const wait = new Wait({ source: agentProcess });
	while (
		!(
			typeListOf(completeEventListOf(agentProcess.output.stdout), type)
				.length >= (params.count ?? 1)
		)
	) {
		await wait.next();
	}
};

const queueEventType = "queue_update";

const QueueEvent = z.looseObject({
	type: z.literal(queueEventType),
	steering: z.array(z.unknown()),
});

const queuedCountOf = (stdout: string): number =>
	typeListOf(completeEventListOf(stdout), queueEventType)
		.map((event) => QueueEvent.safeParse(event).data?.steering.length ?? 0)
		.at(-1) ?? 0;

export const waitForQueued = async (
	agentProcess: AgentProcess,
	count: number,
): Promise<void> => {
	const wait = new Wait({ source: agentProcess });
	while (queuedCountOf(agentProcess.output.stdout) < count) {
		await wait.next();
	}
};

const hasSessionEntry = async (name: string): Promise<boolean> => {
	const run = await podman(["top", name, "pid", "args"]);
	return run.status === 0 && run.stdout.includes(sessionEntryPath);
};

export const waitForNoSessionEntry = async (name: string): Promise<void> => {
	const wait = new Wait();
	while (await hasSessionEntry(name)) {
		await wait.next();
	}
};

export interface RequestPart {
	role: string;
	type: string;
	text: string;
	toolUseId: string;
}

const partListOfMessage = (message: Message): RequestPart[] =>
	typeof message.content === "string"
		? [
				{
					role: message.role,
					type: "text",
					text: message.content,
					toolUseId: "",
				},
			]
		: message.content.map((block) => ({
				role: message.role,
				type: block.type,
				text: block.text ?? "",
				toolUseId: block.tool_use_id ?? "",
			}));

export const partListOf = (request: Request | undefined): RequestPart[] =>
	(request?.messageList ?? []).flatMap(partListOfMessage);

export const lastTextOf = (eventList: Event[]): string => {
	const last = typeListOf(eventList, "message_end")
		.filter((event) => event.message?.role === "assistant")
		.at(-1);
	const content = last?.message?.content ?? [];
	return typeof content === "string"
		? content
		: content.map((block) => block.text ?? "").join("");
};
