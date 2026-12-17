import {
	appendFileSync,
	existsSync,
	readFileSync,
	writeFileSync,
} from "node:fs";
import {
	createServer,
	type IncomingMessage,
	type ServerResponse,
} from "node:http";
import { dirname, join } from "node:path";
import { parseArgs } from "node:util";

interface Usage {
	input: number;
	output: number;
	cacheRead?: number;
	cacheWrite?: number;
}

interface TextStep {
	text: string;
	usage?: Usage;
}

interface ToolStep {
	tool: string;
	input: Record<string, unknown>;
	usage?: Usage;
}

interface ToolListStep {
	toolList: ToolStep[];
	usage?: Usage;
}

interface ErrorStep {
	status: number;
	error?: string;
	message?: string;
	release?: string;
}

type Step = TextStep | ToolStep | ToolListStep | ErrorStep;

type AnswerStep = TextStep | ToolStep | ToolListStep;

interface StepMap {
	[key: string]: Step[];
}

type Script = Step[] | StepMap;

interface UserBlock {
	type?: string;
	text?: string;
}

interface UserMessage {
	role?: string;
	content?: string | UserBlock[];
}

interface Reply {
	response: ServerResponse;
	turn: number;
	body: string;
}

interface Block {
	step: TextStep | ToolStep;
	id: string;
	index: number;
}

const messagePath = "/v1/messages";
const defaultPort = "8080";
const outOfScriptStatus = 400;
const defaultErrorType = "invalid_request_error";
const defaultUsage: Usage = { input: 1, output: 1 };
const fullOutputMark = "{{fullOutputPath}}";
const fullOutputPrefix = "Full output: ";
const fullOutputEnd = "]";
const releaseWaitStep = 50;

const option = parseArgs({
	options: {
		script: { type: "string" },
		log: { type: "string" },
		port: { type: "string", default: defaultPort },
	},
}).values;

const scriptPath = option.script ?? "";
const logPath = option.log ?? "";
const script: Script = JSON.parse(readFileSync(scriptPath, "utf8"));
const turnByKey = new Map<string, number>();
let turn = 0;

const messageKey = "messages";

const messageListOf = (body: string): UserMessage[] => {
	const parsed: Record<string, unknown> = JSON.parse(body);
	const messageList = parsed[messageKey];
	return Array.isArray(messageList) ? messageList : [];
};

const firstUserTextOf = (body: string): string => {
	const content = messageListOf(body).find(
		(message) => message.role === "user",
	)?.content;
	if (typeof content === "string") {
		return content;
	}
	return (content ?? []).map((block) => block.text ?? "").join("");
};

const keyedStepOf = (map: StepMap, body: string): Step | undefined => {
	const text = firstUserTextOf(body);
	const key = Object.keys(map).find((item) => text.includes(item));
	if (key === undefined) {
		return undefined;
	}
	const keyTurn = (turnByKey.get(key) ?? 0) + 1;
	turnByKey.set(key, keyTurn);
	return map[key]?.[keyTurn - 1];
};

const stepOf = (body: string): Step | undefined =>
	Array.isArray(script) ? script[turn - 1] : keyedStepOf(script, body);

const send = (
	response: ServerResponse,
	data: Record<string, unknown>,
): void => {
	response.write(`event: ${data.type}\ndata: ${JSON.stringify(data)}\n\n`);
};

const sendError = (response: ServerResponse, step: ErrorStep): void => {
	response.writeHead(step.status, { "content-type": "application/json" });
	response.end(
		JSON.stringify({
			type: "error",
			error: {
				type: step.error ?? defaultErrorType,
				message: step.message ?? `the fake answers ${step.status}`,
			},
		}),
	);
};

const sendReleased = (response: ServerResponse, step: ErrorStep): void => {
	const isHeld =
		step.release !== undefined &&
		!existsSync(join(dirname(scriptPath), step.release));
	if (isHeld) {
		setTimeout(sendReleased, releaseWaitStep, response, step);
		return;
	}
	sendError(response, step);
};

const fullOutputPathOf = (body: string): string => {
	const at = body.lastIndexOf(fullOutputPrefix);
	if (at === -1) {
		return "";
	}
	const start = at + fullOutputPrefix.length;
	return body.slice(start, body.indexOf(fullOutputEnd, start));
};

const inputOf = (step: ToolStep, reply: Reply): Record<string, unknown> =>
	Object.fromEntries(
		Object.entries(step.input).map(([key, value]) => [
			key,
			value === fullOutputMark ? fullOutputPathOf(reply.body) : value,
		]),
	);

const blockListOf = (step: AnswerStep, reply: Reply): Block[] => {
	if ("toolList" in step) {
		return step.toolList.map((item, position) => ({
			step: item,
			id: `toolu_${reply.turn}_${position + 1}`,
			index: position,
		}));
	}
	return [{ step, id: `toolu_${reply.turn}`, index: 0 }];
};

const startOf = (block: Block): unknown =>
	"tool" in block.step
		? { type: "tool_use", id: block.id, name: block.step.tool, input: {} }
		: { type: "text", text: "" };

const deltaOf = (block: Block, reply: Reply): unknown =>
	"tool" in block.step
		? {
				type: "input_json_delta",
				partial_json: JSON.stringify(inputOf(block.step, reply)),
			}
		: { type: "text_delta", text: block.step.text };

const sendBlock = (block: Block, reply: Reply): void => {
	send(reply.response, {
		type: "content_block_start",
		index: block.index,
		content_block: startOf(block),
	});
	send(reply.response, {
		type: "content_block_delta",
		index: block.index,
		delta: deltaOf(block, reply),
	});
	send(reply.response, { type: "content_block_stop", index: block.index });
};

const stream = (step: AnswerStep, reply: Reply): void => {
	const { response } = reply;
	const usage = step.usage ?? defaultUsage;
	const blockList = blockListOf(step, reply);
	response.writeHead(200, { "content-type": "text/event-stream" });
	send(response, {
		type: "message_start",
		message: {
			id: `msg_${reply.turn}`,
			type: "message",
			role: "assistant",
			model: "fake-model",
			content: [],
			stop_reason: null,
			stop_sequence: null,
			usage: {
				input_tokens: usage.input,
				output_tokens: 0,
				cache_read_input_tokens: usage.cacheRead ?? 0,
				cache_creation_input_tokens: usage.cacheWrite ?? 0,
			},
		},
	});
	for (const block of blockList) {
		sendBlock(block, reply);
	}
	send(response, {
		type: "message_delta",
		delta: {
			stop_reason: "text" in step ? "end_turn" : "tool_use",
			stop_sequence: null,
		},
		usage: { output_tokens: usage.output },
	});
	send(response, { type: "message_stop" });
	response.end();
};

const answer = (body: string, response: ServerResponse): void => {
	appendFileSync(logPath, `${JSON.stringify(JSON.parse(body))}\n`);
	turn += 1;
	const step = stepOf(body);
	if (step === undefined) {
		sendError(response, { status: outOfScriptStatus });
		return;
	}
	if ("status" in step) {
		sendReleased(response, step);
		return;
	}
	stream(step, { response, turn, body });
};

const handle = (request: IncomingMessage, response: ServerResponse): void => {
	const path = new URL(request.url ?? "", "http://fake").pathname;
	if (request.method !== "POST" || path !== messagePath) {
		sendError(response, { status: 404 });
		return;
	}
	let body = "";
	request.setEncoding("utf8");
	request.on("data", (chunk: string) => {
		body += chunk;
	});
	request.on("end", () => answer(body, response));
};

const server = createServer(handle);

server.listen(Number(option.port), () => {
	writeFileSync(logPath, "");
	console.log(`listening on ${option.port}`);
});

process.on("SIGTERM", () => process.exit(0));
