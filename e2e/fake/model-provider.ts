import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import {
	createServer,
	type IncomingMessage,
	type ServerResponse,
} from "node:http";
import { parseArgs } from "node:util";

interface Usage {
	input: number;
	output: number;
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

interface ErrorStep {
	status: number;
}

type Step = TextStep | ToolStep | ErrorStep;

interface Reply {
	response: ServerResponse;
	turn: number;
}

const messagePath = "/v1/messages";
const defaultPort = "8080";
const outOfScriptStatus = 400;
const defaultUsage: Usage = { input: 1, output: 1 };

const option = parseArgs({
	options: {
		script: { type: "string" },
		log: { type: "string" },
		port: { type: "string", default: defaultPort },
	},
}).values;

const scriptPath = option.script ?? "";
const logPath = option.log ?? "";
const stepList: Step[] = JSON.parse(readFileSync(scriptPath, "utf8"));
let turn = 0;

const send = (
	response: ServerResponse,
	data: Record<string, unknown>,
): void => {
	response.write(`event: ${data.type}\ndata: ${JSON.stringify(data)}\n\n`);
};

const sendError = (response: ServerResponse, status: number): void => {
	response.writeHead(status, { "content-type": "application/json" });
	response.end(
		JSON.stringify({
			type: "error",
			error: {
				type: "invalid_request_error",
				message: `the fake answers ${status}`,
			},
		}),
	);
};

const blockOf = (step: TextStep | ToolStep, reply: Reply): unknown =>
	"tool" in step
		? {
				type: "tool_use",
				id: `toolu_${reply.turn}`,
				name: step.tool,
				input: {},
			}
		: { type: "text", text: "" };

const deltaOf = (step: TextStep | ToolStep): unknown =>
	"tool" in step
		? { type: "input_json_delta", partial_json: JSON.stringify(step.input) }
		: { type: "text_delta", text: step.text };

const stream = (step: TextStep | ToolStep, reply: Reply): void => {
	const { response } = reply;
	const usage = step.usage ?? defaultUsage;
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
			usage: { input_tokens: usage.input, output_tokens: 0 },
		},
	});
	send(response, {
		type: "content_block_start",
		index: 0,
		content_block: blockOf(step, reply),
	});
	send(response, {
		type: "content_block_delta",
		index: 0,
		delta: deltaOf(step),
	});
	send(response, {
		type: "content_block_stop",
		index: 0,
	});
	send(response, {
		type: "message_delta",
		delta: {
			stop_reason: "tool" in step ? "tool_use" : "end_turn",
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
	const step = stepList[turn - 1];
	if (step === undefined) {
		sendError(response, outOfScriptStatus);
		return;
	}
	if ("status" in step) {
		sendError(response, step.status);
		return;
	}
	stream(step, { response, turn });
};

const handle = (request: IncomingMessage, response: ServerResponse): void => {
	const path = new URL(request.url ?? "", "http://fake").pathname;
	if (request.method !== "POST" || path !== messagePath) {
		sendError(response, 404);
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
