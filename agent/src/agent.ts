import { type ChildProcess, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { posix } from "node:path";
import { finished, type Readable, type Writable } from "node:stream";
import { setTimeout as sleep } from "node:timers/promises";
import { withMethod } from "@kanthord/contracts/src/method.ts";
import {
	AgentError,
	ContainerError,
	ErrorCode,
	isErrorCode,
	MountTarget,
	stopLimitSecond,
} from "@kanthord/contracts/src/v1/agent.ts";
import {
	type Agent,
	modelTextOf,
	PlatformKind,
	platformSchema,
	RunInput,
} from "@kanthord/contracts/src/v1/platform.ts";
import { z } from "zod";
import { CONNECT_PAUSE_MILLISECOND_LIST } from "./constant.ts";
import { requireCredentialFile } from "./credential.ts";
import { nodeProgram, sessionEntry } from "./entry.ts";
import { dataOf, errorOfLine } from "./error.ts";
import { SessionStatus } from "./output.ts";
import {
	endSession,
	isUnconnected,
	lastLineOf,
	podman,
	requireAnswer,
} from "./podman.ts";
import {
	imageNameListOf,
	requireVariableList,
	variableArgumentListOf,
} from "./variable.ts";

export interface OutputReader<T> {
	read(location: string): Promise<T>;
}

export interface ContainerAgentParams<T> {
	name: string;
	image: string;
	output: OutputReader<T>;
	credential?: string;
}

const ContainerAgentParams = z.object({
	name: z.string(),
	image: z.string(),
	output: withMethod<OutputReader<unknown>>(["read"]),
	credential: z.string().optional(),
});

export const noOutput: OutputReader<undefined> = {
	read: async () => undefined,
};

interface Ended {
	status: number | null;
	stderr: string;
	hasOutput: boolean;
}

interface ExecParams {
	name: string;
	input: RunInput;
	sessionFile: string;
}

interface Exec {
	child: ChildProcess;
	message: Readable | undefined;
	cut: AbortController;
	closing: Promise<Ended>;
}

const killedStatus = 137;
const stderrLimit = 1024 * 1024;
const millisecondPerSecond = 1000;
const endMargin = 5000;
const endStep = 200;
const endLimit = stopLimitSecond * millisecondPerSecond + endMargin;

const lastLineStartOf = (text: string): number =>
	text.lastIndexOf("\n", text.trimEnd().length - 1) + 1;

const tailOf = (text: string): string =>
	text.slice(Math.max(lastLineStartOf(text), text.length - stderrLimit));

class TextTail {
	readonly #chunkList: string[] = [];
	#keptLength = 0;

	add(chunk: string): void {
		const text = z.parse(z.string(), chunk);
		this.#chunkList.push(text);
		this.#keptLength += text.length;
		let first = this.#chunkList[0];
		while (
			first !== undefined &&
			this.#keptLength - first.length >= stderrLimit
		) {
			this.#chunkList.shift();
			this.#keptLength -= first.length;
			first = this.#chunkList[0];
		}
	}

	text(): string {
		return tailOf(this.#chunkList.join(""));
	}
}

const flush = (event: Writable | undefined): Promise<void> =>
	new Promise((settle) => {
		if (event === undefined || event.destroyed) {
			settle();
			return;
		}
		event.write("", () => settle());
	});

const sessionFileExtension = ".jsonl";

const sessionArgumentListOf = (
	input: RunInput,
	sessionFile: string,
): string[] => [
	"--model",
	modelTextOf(input.llm),
	...(input.llm.credential === undefined
		? []
		: ["--credential", input.llm.credential.path]),
	"--directory",
	MountTarget.directory,
	"--session",
	sessionFile,
	...(input.message === undefined ? [] : ["--message"]),
	...(input.llm.base_url === undefined
		? []
		: ["--base-url", input.llm.base_url]),
	...(input.llm.cost_limit_usd === undefined
		? []
		: ["--cost-limit-usd", String(input.llm.cost_limit_usd)]),
	"--",
	input.prompt,
];

const execArgumentListOf = ({
	name,
	input,
	sessionFile,
}: ExecParams): string[] => [
	"exec",
	...(input.message === undefined ? [] : ["--interactive"]),
	...variableArgumentListOf(input.llm.variables),
	name,
	nodeProgram,
	sessionEntry,
	...sessionArgumentListOf(input, sessionFile),
];

const pipeEvent = (child: ChildProcess, event: Writable | undefined): void => {
	const stdout = child.stdout;
	if (stdout === null) {
		return;
	}
	if (event === undefined) {
		stdout.resume();
		return;
	}
	stdout.pipe(event, { end: false });
	const stopDiscard = finished(event, { readable: false }, () =>
		stdout.resume(),
	);
	child.once("close", () => stopDiscard());
};

const pipeMessage = (exec: Omit<Exec, "closing">): void => {
	const stdin = exec.child.stdin;
	const message = exec.message;
	if (message === undefined || stdin === null || exec.cut.signal.aborted) {
		return;
	}
	if (message.destroyed || message.readableEnded) {
		stdin.end();
		return;
	}
	message.once("close", () => stdin.end());
	message.pipe(stdin);
};

const requireVariable = async (
	nameList: string[],
	image: string,
): Promise<void> => {
	if (nameList.length === 0) {
		return;
	}
	const result = requireAnswer(
		await podman([
			"image",
			"inspect",
			"--format",
			"{{json .Config.Env}}",
			image,
		]),
	);
	requireVariableList(nameList, imageNameListOf(result.stdout));
};

const startExec = (params: ExecParams): Exec => {
	const input = params.input;
	const child = spawn("podman", execArgumentListOf(params), {
		stdio: [input.message === undefined ? "ignore" : "pipe", "pipe", "pipe"],
		detached: true,
	});
	const link = { child, message: input.message, cut: new AbortController() };
	const output = { isSeen: false };
	child.stdin?.on("error", () => undefined);
	input.message?.on("error", () => child.stdin?.end());
	child.stdout?.once("data", () => {
		output.isSeen = true;
		pipeMessage(link);
	});
	pipeEvent(child, input.event);
	const closing = new Promise<Ended>((settle) => {
		const stderr = new TextTail();
		child.stderr?.setEncoding("utf8");
		child.stderr?.on("data", (chunk: string) => stderr.add(chunk));
		child.on("error", () =>
			settle({ status: null, stderr: stderr.text(), hasOutput: output.isSeen }),
		);
		child.on("close", (status) =>
			settle({ status, stderr: stderr.text(), hasOutput: output.isSeen }),
		);
	});
	return { ...link, closing };
};

const cutMessage = (exec: Exec): void => {
	exec.cut.abort();
	if (exec.child.stdin !== null) {
		exec.message?.unpipe(exec.child.stdin);
	}
};

export class ContainerAgent<T> implements Agent<T> {
	readonly #params: ContainerAgentParams<T>;
	readonly #sessionFile = posix.join(
		MountTarget.session,
		`${randomUUID()}${sessionFileExtension}`,
	);
	#isStarted = false;
	#isBusy = false;
	#isStopRequested = false;
	#exec: Exec | undefined;
	#stopping: Promise<void> | undefined;

	constructor(params: ContainerAgentParams<T>) {
		z.parse(ContainerAgentParams, params);
		this.#params = params;
	}

	start(): Promise<void> {
		this.#isStarted = !this.#isStopRequested;
		return Promise.resolve();
	}

	async run(value: RunInput): Promise<T> {
		const result = z.safeParse(RunInput, value);
		const accepted = z.safeParse(platformSchema[PlatformKind.container], value);
		const issue = accepted.error?.issues[0];
		const isKnown = (result.error?.issues ?? []).some((item) =>
			isErrorCode(item.message),
		);
		if (issue !== undefined && !isKnown) {
			throw new AgentError(ErrorCode.runUnsupported, {
				detail: {
					platform: PlatformKind.container,
					path: issue.path.map(String),
				},
			});
		}
		if (this.#isBusy) {
			throw new AgentError(ErrorCode.runBusy);
		}
		if (!this.#isStarted || this.#isStopRequested) {
			throw new AgentError(ErrorCode.runNotStarted);
		}
		this.#isBusy = true;
		try {
			return await this.#run(dataOf(result));
		} finally {
			this.#isBusy = false;
		}
	}

	async stop(): Promise<void> {
		this.#isStopRequested = true;
		this.#stopping ??= this.#end();
		await this.#stopping;
	}

	async #requireCredential(input: RunInput): Promise<void> {
		const path = input.llm.credential?.path;
		const directory = this.#params.credential;
		if (path === undefined) {
			return;
		}
		if (directory === undefined) {
			throw new ContainerError(ErrorCode.credentialUnmounted, {
				detail: { path },
			});
		}
		await requireCredentialFile({ directory, path });
	}

	async #run(input: RunInput): Promise<T> {
		await this.#requireCredential(input);
		await requireVariable(input.llm.variables, this.#params.image);
		if (this.#isStopRequested) {
			throw new AgentError(ErrorCode.promptStopped);
		}
		const ended = await this.#session({
			name: this.#params.name,
			input,
			sessionFile: this.#sessionFile,
		});
		await flush(input.event);
		this.#requireSettled(ended);
		return this.#params.output.read(input.output ?? "");
	}

	async #session(params: ExecParams): Promise<Ended> {
		let ended = await this.#sessionOnce(params);
		for (const pause of CONNECT_PAUSE_MILLISECOND_LIST) {
			if (this.#isStopRequested || !isUnconnected(ended)) {
				return ended;
			}
			await sleep(pause);
			if (this.#isStopRequested) {
				return ended;
			}
			ended = await this.#sessionOnce(params);
		}
		return ended;
	}

	async #sessionOnce(params: ExecParams): Promise<Ended> {
		const exec = startExec(params);
		this.#exec = exec;
		const ended = await exec.closing;
		cutMessage(exec);
		this.#exec = undefined;
		return ended;
	}

	#requireSettled(ended: Ended): void {
		if (ended.status === SessionStatus.settled) {
			return;
		}
		if (ended.status === SessionStatus.error) {
			throw errorOfLine(lastLineOf(ended.stderr));
		}
		if (ended.status === killedStatus) {
			throw new ContainerError(ErrorCode.commandKilled, {
				detail: { name: this.#params.name },
			});
		}
		if (this.#isStopRequested) {
			throw new AgentError(ErrorCode.promptStopped);
		}
		throw new ContainerError(ErrorCode.engineUnavailable, {
			detail: { reason: lastLineOf(ended.stderr) },
		});
	}

	async #end(): Promise<void> {
		const start = Date.now();
		while (this.#exec !== undefined && Date.now() - start < endLimit) {
			const exec = this.#exec;
			cutMessage(exec);
			await endSession(this.#params.name);
			await Promise.race([exec.closing, sleep(endStep)]);
		}
	}
}
