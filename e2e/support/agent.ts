import { type ChildProcess, execFile, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { z } from "zod";

export interface Run {
	status: number | null;
	stdout: string;
	stderr: string;
}

export interface AgentOutput {
	stdout: string;
	stderr: string;
}

export interface AgentProcess {
	child: ChildProcess;
	result: Promise<Run>;
	output: AgentOutput;
}

export interface AgentParams {
	env?: NodeJS.ProcessEnv;
	isGroup?: boolean;
	umask?: string;
}

export interface StepUsage {
	input: number;
	output: number;
}

export interface TextStep {
	text: string;
	usage?: StepUsage;
}

export interface ToolStep {
	tool: string;
	input: Record<string, unknown>;
	usage?: StepUsage;
}

export interface ToolListStep {
	toolList: ToolStep[];
}

export interface ErrorStep {
	status: number;
	delayMillisecond?: number;
}

export type Step = TextStep | ToolStep | ToolListStep | ErrorStep;

export interface StepMap {
	[key: string]: Step[];
}

export type Script = Step[] | StepMap;

export interface Sandbox {
	id: string;
	directory: string;
	network: string;
	fake: string;
	config: string;
	work: string;
	session: string;
	log: string;
}

export interface RunParams {
	prompt?: string;
	model?: string;
	variables?: string[];
	directory?: string;
	runOptionList?: string[];
}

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

export const repository = resolve(import.meta.dirname, "..", "..");
export const agentCommand = join(repository, "agent", "src", "command.ts");
export const sessionEntry = join(repository, "agent", "src", "session.ts");
export const clientCommand = join(repository, "client", "src", "command.ts");
export const contractCommand = join(
	repository,
	"contracts",
	"src",
	"command.ts",
);
export const agentLabel = "io.kanthord.agent.name";
const imageVariable = "KANTHORD_AGENT_IMAGE";
const repositoryHashLength = 12;
const testImage = `kanthord-agent-test-${createHash("sha256")
	.update(repository)
	.digest("hex")
	.slice(0, repositoryHashLength)}`;
const fakeFile = join(repository, "e2e", "fake", "model-provider.ts");
export const baseImage =
	"docker.io/library/node:24-bookworm-slim@sha256:f3690d9da7fcdea20facb2f14f08cbd0f6e442164d8b4bae44f11e850597b48f";
export const fakeModel = "anthropic/claude-sonnet-4-6";
export const keyVariable = "ANTHROPIC_API_KEY";
const madeUpKey = "kanthord-made-up-key";
export const sessionEntryPath = "/kanthord/agent/src/session.ts";
export const stopLimit = 10_000;
const fakePort = 8080;
const waitStep = 50;
const waitLimit = 60_000;
const slotLimit = 8;
const slotRoot = join(tmpdir(), "kanthord-agent-slot");
const slotOwnerFile = "pid";
const slotWaitLimit = 300_000;

export const uniqueId = (): string =>
	Math.random().toString(36).slice(2, 10).padEnd(8, "0");

const groupScript = '"$0" "$@"; sleep 600';

const umaskScriptOf = (umask: string): string =>
	`umask ${umask} && exec "$0" "$@"`;

const commandListOf = (
	file: string,
	argumentList: string[],
	params: AgentParams,
): string[] => {
	const nodeList = [process.execPath, file, ...argumentList];
	if (params.isGroup === true) {
		return ["sh", "-c", groupScript, ...nodeList];
	}
	return params.umask === undefined
		? nodeList
		: ["sh", "-c", umaskScriptOf(params.umask), ...nodeList];
};

const start = (
	file: string,
	argumentList: string[],
	params: AgentParams = {},
): AgentProcess => {
	const [command = "", ...commandArgumentList] = commandListOf(
		file,
		argumentList,
		params,
	);
	const child = spawn(command, commandArgumentList, {
		detached: params.isGroup === true,
		env: {
			...process.env,
			[imageVariable]: testImage,
			[keyVariable]: madeUpKey,
			...params.env,
		},
	});
	const output: AgentOutput = { stdout: "", stderr: "" };
	child.stdout.setEncoding("utf8");
	child.stderr.setEncoding("utf8");
	child.stdin.on("error", () => undefined);
	child.stdout.on("data", (chunk: string) => {
		output.stdout += chunk;
	});
	child.stderr.on("data", (chunk: string) => {
		output.stderr += chunk;
	});
	const result = new Promise<Run>((settle) => {
		child.on("close", (status) =>
			settle({ status, stdout: output.stdout, stderr: output.stderr }),
		);
	});
	return { child, result, output };
};

export const startAgent = (
	argumentList: string[],
	params: AgentParams = {},
): AgentProcess => start(agentCommand, argumentList, params);

export const agent = (
	argumentList: string[],
	params: AgentParams = {},
): Promise<Run> => startAgent(argumentList, params).result;

export const startClient = (
	argumentList: string[],
	params: AgentParams = {},
): AgentProcess => start(clientCommand, argumentList, params);

export const runClient = (
	argumentList: string[],
	params: AgentParams = {},
): Promise<Run> => startClient(argumentList, params).result;

export const runContract = (argumentList: string[]): Promise<Run> =>
	start(contractCommand, argumentList).result;

export const runSessionEntry = (
	argumentList: string[],
	params: AgentParams = {},
): Promise<Run> => start(sessionEntry, argumentList, params).result;

export const podman = (argumentList: string[]): Promise<Run> =>
	new Promise((settle) => {
		execFile(
			"podman",
			argumentList,
			{ encoding: "utf8" },
			(error, stdout, stderr) => {
				const code = error === null ? 0 : error.code;
				settle({
					status: typeof code === "number" ? code : null,
					stdout,
					stderr,
				});
			},
		);
	});

export class Wait {
	readonly #deadline: number;

	constructor(limit: number = waitLimit) {
		this.#deadline = Date.now() + limit;
	}

	async next(): Promise<void> {
		if (Date.now() > this.#deadline) {
			throw new Error("the wait reached its limit");
		}
		await sleep(waitStep);
	}
}

export const waitForFile = async (path: string): Promise<void> => {
	const wait = new Wait();
	while (!existsSync(path)) {
		await wait.next();
	}
};

export const buildImage = async (): Promise<Run> => {
	const run = await agent(["image"]);
	if (run.status !== 0) {
		throw new Error(
			`agent image failed. The agent tests need a running Podman.\n${run.stderr}`,
		);
	}
	return run;
};

const startFake = async (sandbox: Sandbox, script: Script): Promise<void> => {
	const data = join(sandbox.directory, "fake");
	mkdirSync(data);
	writeFileSync(join(data, "script.json"), JSON.stringify(script));
	const run = await podman([
		"run",
		"--detach",
		"--name",
		sandbox.fake,
		"--network",
		sandbox.network,
		"--volume",
		`${fakeFile}:/fake/model-provider.ts:ro`,
		"--volume",
		`${data}:/data`,
		baseImage,
		"node",
		"/fake/model-provider.ts",
		"--script",
		"/data/script.json",
		"--log",
		"/data/request.jsonl",
		"--port",
		String(fakePort),
	]);
	if (run.status !== 0) {
		throw new Error(`the fake did not start. ${run.stderr}`);
	}
	await waitForFile(sandbox.log);
};

export const containerListOn = async (sandbox: Sandbox): Promise<string[]> => {
	const run = await podman([
		"ps",
		"--all",
		"--filter",
		`network=${sandbox.network}`,
		"--format",
		"{{.Names}}",
	]);
	return run.stdout
		.split("\n")
		.filter((name) => name !== "" && name !== sandbox.fake);
};

export const isRunning = async (name: string): Promise<boolean> => {
	const run = await podman(["inspect", name, "--format", "{{.State.Running}}"]);
	return run.stdout.trim() === "true";
};

export const hasContainer = async (name: string): Promise<boolean> => {
	const run = await podman(["container", "exists", name]);
	return run.status === 0;
};

const removeSandbox = async (sandbox: Sandbox): Promise<void> => {
	const run = await podman([
		"ps",
		"--all",
		"--quiet",
		"--filter",
		`network=${sandbox.network}`,
	]);
	const idList = run.stdout.split("\n").filter((id) => id !== "");
	if (idList.length > 0) {
		await podman(["rm", "--force", "--time", "0", ...idList]);
	}
	await podman(["network", "rm", "--force", sandbox.network]);
	rmSync(sandbox.directory, { recursive: true, force: true });
};

const isAlive = (pid: number): boolean => {
	try {
		process.kill(pid, 0);
		return true;
	} catch {
		return false;
	}
};

const ownerOf = (slot: string): number => {
	try {
		return Number(readFileSync(join(slot, slotOwnerFile), "utf8"));
	} catch {
		return Number.NaN;
	}
};

const takeSlot = (slot: string): boolean => {
	const owner = ownerOf(slot);
	if (Number.isInteger(owner) && owner > 0 && !isAlive(owner)) {
		rmSync(slot, { recursive: true, force: true });
	}
	try {
		mkdirSync(slot);
	} catch {
		return false;
	}
	writeFileSync(join(slot, slotOwnerFile), String(process.pid));
	return true;
};

const slotList = Array.from({ length: slotLimit }, (_, position) =>
	join(slotRoot, String(position)),
);

const takeAgentSlot = async (): Promise<string> => {
	mkdirSync(slotRoot, { recursive: true });
	const deadline = Date.now() + slotWaitLimit;
	let slot = slotList.find(takeSlot);
	while (slot === undefined && Date.now() < deadline) {
		await sleep(waitStep);
		slot = slotList.find(takeSlot);
	}
	if (slot === undefined) {
		throw new Error(
			`no agent slot under ${slotRoot} after ${slotWaitLimit} ms, held by the processes ${slotList.map(ownerOf).join(", ")}`,
		);
	}
	return slot;
};

const sandboxPlaceOf = (directory: string): Sandbox => {
	const id = uniqueId();
	return {
		id,
		directory,
		network: `kanthord-test-${id}`,
		fake: `kanthord-fake-${id}`,
		config: join(directory, "config"),
		work: join(directory, "work"),
		session: join(directory, "session"),
		log: join(directory, "fake", "request.jsonl"),
	};
};

const turnRoot = join(tmpdir(), "kanthord-agent-turn");
const turnWaitLimit = 2_400_000;

export const takeTurn = async (name: string): Promise<void> => {
	mkdirSync(turnRoot, { recursive: true });
	const turn = join(turnRoot, name);
	const deadline = Date.now() + turnWaitLimit;
	while (!takeSlot(turn)) {
		if (Date.now() > deadline) {
			throw new Error(
				`no turn ${name} after ${turnWaitLimit} ms, held by the process ${ownerOf(turn)}`,
			);
		}
		await sleep(waitStep);
	}
};

export const releaseTurn = (name: string): void => {
	const turn = join(turnRoot, name);
	if (ownerOf(turn) === process.pid) {
		rmSync(turn, { recursive: true, force: true });
	}
};

export type HeldSandbox = Sandbox & AsyncDisposable;

export class SandboxLease implements HeldSandbox {
	readonly id: string;
	readonly directory: string;
	readonly network: string;
	readonly fake: string;
	readonly config: string;
	readonly work: string;
	readonly session: string;
	readonly log: string;
	readonly #stack: AsyncDisposableStack;

	constructor(sandbox: Sandbox, stack: AsyncDisposableStack) {
		this.id = sandbox.id;
		this.directory = sandbox.directory;
		this.network = sandbox.network;
		this.fake = sandbox.fake;
		this.config = sandbox.config;
		this.work = sandbox.work;
		this.session = sandbox.session;
		this.log = sandbox.log;
		this.#stack = stack;
	}

	[Symbol.asyncDispose](): Promise<void> {
		return this.#stack.disposeAsync();
	}
}

export const sandboxOf = async (script: Script): Promise<HeldSandbox> => {
	await using stack = new AsyncDisposableStack();
	const slot = await takeAgentSlot();
	stack.defer(() => rmSync(slot, { recursive: true, force: true }));
	const sandbox = sandboxPlaceOf(
		mkdtempSync(join(tmpdir(), "kanthord-agent-")),
	);
	stack.defer(() => removeSandbox(sandbox));
	for (const path of [sandbox.config, sandbox.work, sandbox.session]) {
		mkdirSync(path);
	}
	await podman(["network", "create", "--internal", sandbox.network]);
	await startFake(sandbox, script);
	return new SandboxLease(sandbox, stack.move());
};

export const baseUrlOf = (sandbox: Sandbox): string =>
	`http://${sandbox.fake}:${fakePort}`;

export const sessionEntryIdOf = async (name: string): Promise<string> => {
	const run = await podman(["top", name, "pid", "args"]);
	const line = run.stdout
		.split("\n")
		.find((item) => item.includes(sessionEntryPath));
	const id = line?.trim().split(" ")[0] ?? "";
	if (id === "") {
		throw new Error(`no session entry in ${name}\n${run.stdout}`);
	}
	return id;
};

export const signalSessionEntry = async (
	name: string,
	signal: string,
): Promise<Run> =>
	podman([
		"exec",
		name,
		"sh",
		"-c",
		`kill -${signal} ${await sessionEntryIdOf(name)}`,
	]);

export const runArgumentList = (
	sandbox: Sandbox,
	params: RunParams = {},
): string[] => [
	"run",
	"--network",
	sandbox.network,
	"--model",
	params.model ?? fakeModel,
	"--base-url",
	baseUrlOf(sandbox),
	"--directory",
	params.directory ?? sandbox.work,
	"--session",
	sandbox.session,
	...(params.runOptionList ?? []),
	...(params.variables ?? [keyVariable]).flatMap((name) => ["--env", name]),
	params.prompt ?? "Do the task.",
];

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

export const requestListOf = (sandbox: Sandbox): Request[] =>
	readFileSync(sandbox.log, "utf8")
		.split("\n")
		.filter((line) => line !== "")
		.map(requestOf);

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

export const sessionFileListOf = (sandbox: Sandbox): string[] =>
	readdirSync(sandbox.session).filter((name) => name.endsWith(".jsonl"));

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
	stdout
		.slice(0, stdout.lastIndexOf("\n") + 1)
		.split("\n")
		.filter((line) => line !== "")
		.map((line) => Event.parse(JSON.parse(line)));

export interface EventParams {
	count?: number;
}

export const waitForEvent = async (
	agentProcess: AgentProcess,
	type: string,
	params: EventParams = {},
): Promise<void> => {
	const wait = new Wait();
	while (
		!(
			typeListOf(completeEventListOf(agentProcess.output.stdout), type)
				.length >= (params.count ?? 1)
		)
	) {
		await wait.next();
	}
};

export const messageLineOf = (text: string): string =>
	`${JSON.stringify({ text })}\n`;

export const sendInput = (
	agentProcess: AgentProcess,
	input: string | Buffer,
): Promise<void> =>
	new Promise((settle) => {
		agentProcess.child.stdin?.write(input, () => settle());
	});

export const closeInput = (agentProcess: AgentProcess): void => {
	agentProcess.child.stdin?.end();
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
