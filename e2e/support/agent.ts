import { type ChildProcess, execFile, spawn } from "node:child_process";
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

export interface Run {
	status: number | null;
	stdout: string;
	stderr: string;
}

export interface AgentProcess {
	child: ChildProcess;
	result: Promise<Run>;
}

export interface AgentParams {
	env?: NodeJS.ProcessEnv;
}

export interface TextStep {
	text: string;
}

export interface ToolStep {
	tool: string;
	input: Record<string, unknown>;
}

export interface ErrorStep {
	status: number;
}

export type Step = TextStep | ToolStep | ErrorStep;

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
	modelFile?: string;
	directory?: string;
	runOptionList?: string[];
}

export interface ContentBlock {
	type: string;
	text?: string;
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
export const agentLabel = "io.kanthord.agent.name";
const fakeFile = join(repository, "e2e", "fake", "model-provider.ts");
export const baseImage =
	"docker.io/library/node:24-bookworm-slim@sha256:f3690d9da7fcdea20facb2f14f08cbd0f6e442164d8b4bae44f11e850597b48f";
export const fakeModel = "fake/fake-model";
export const stopLimit = 10_000;
const fakePort = 8080;
const waitStep = 50;
const waitLimit = 60_000;

export const uniqueId = (): string =>
	Math.random().toString(36).slice(2, 10).padEnd(8, "0");

const start = (
	file: string,
	argumentList: string[],
	params: AgentParams = {},
): AgentProcess => {
	const child = spawn(process.execPath, [file, ...argumentList], {
		env: { ...process.env, ...params.env },
	});
	let stdout = "";
	let stderr = "";
	child.stdout.setEncoding("utf8");
	child.stderr.setEncoding("utf8");
	child.stdout.on("data", (chunk: string) => {
		stdout += chunk;
	});
	child.stderr.on("data", (chunk: string) => {
		stderr += chunk;
	});
	const result = new Promise<Run>((settle) => {
		child.on("close", (status) => settle({ status, stdout, stderr }));
	});
	return { child, result };
};

export const startAgent = (
	argumentList: string[],
	params: AgentParams = {},
): AgentProcess => start(agentCommand, argumentList, params);

export const agent = (
	argumentList: string[],
	params: AgentParams = {},
): Promise<Run> => startAgent(argumentList, params).result;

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

export const waitFor = async (check: () => boolean): Promise<void> => {
	const start = Date.now();
	while (!check()) {
		if (Date.now() - start > waitLimit) {
			throw new Error("the wait reached its limit");
		}
		await sleep(waitStep);
	}
};

export const waitForFile = (path: string): Promise<void> =>
	waitFor(() => existsSync(path));

export const buildImage = async (): Promise<Run> => {
	const run = await agent(["image"]);
	if (run.status !== 0) {
		throw new Error(
			`agent image failed. The agent tests need a running Podman.\n${run.stderr}`,
		);
	}
	return run;
};

const modelFileOf = (fake: string): string =>
	JSON.stringify({
		providers: {
			fake: {
				baseUrl: `http://${fake}:${fakePort}`,
				api: "anthropic-messages",
				apiKey: "fake-key",
				models: [{ id: "fake-model", contextWindow: 100_000, maxTokens: 1000 }],
			},
		},
	});

const startFake = async (sandbox: Sandbox, stepList: Step[]): Promise<void> => {
	const data = join(sandbox.directory, "fake");
	mkdirSync(data);
	writeFileSync(join(data, "script.json"), JSON.stringify(stepList));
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

export const withSandbox = async (
	stepList: Step[],
	use: (sandbox: Sandbox) => Promise<void>,
): Promise<void> => {
	const id = uniqueId();
	const directory = mkdtempSync(join(tmpdir(), "kanthord-agent-"));
	const sandbox = {
		id,
		directory,
		network: `kanthord-test-${id}`,
		fake: `kanthord-fake-${id}`,
		config: join(directory, "config"),
		work: join(directory, "work"),
		session: join(directory, "session"),
		log: join(directory, "fake", "request.jsonl"),
	};
	for (const path of [sandbox.config, sandbox.work, sandbox.session]) {
		mkdirSync(path);
	}
	writeFileSync(join(sandbox.config, "models.json"), modelFileOf(sandbox.fake));
	try {
		await podman(["network", "create", "--internal", sandbox.network]);
		await startFake(sandbox, stepList);
		await use(sandbox);
	} finally {
		await removeSandbox(sandbox);
	}
};

export const runArgumentList = (
	sandbox: Sandbox,
	params: RunParams = {},
): string[] => [
	"run",
	"--network",
	sandbox.network,
	"--model",
	params.model ?? fakeModel,
	"--models",
	params.modelFile ?? join(sandbox.config, "models.json"),
	"--directory",
	params.directory ?? sandbox.work,
	"--session",
	sandbox.session,
	...(params.runOptionList ?? []),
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
