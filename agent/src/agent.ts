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
	MountTarget,
	stopLimitSecond,
} from "@kanthord/contracts/src/v1/agent.ts";
import { type Agent, RunInput } from "@kanthord/contracts/src/v1/platform.ts";
import { z } from "zod";
import { sessionEntry } from "./entry.ts";
import { dataOf, errorOfLine } from "./error.ts";
import { SessionStatus } from "./output.ts";
import { endSession, lastLineOf, podman, requireAnswer } from "./podman.ts";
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
}

const ContainerAgentParams = z.object({
	name: z.string(),
	image: z.string(),
	output: withMethod<OutputReader<unknown>>(["read"]),
});

export const noOutput: OutputReader<undefined> = {
	read: async () => undefined,
};

interface Ended {
	status: number | null;
	stderr: string;
}

interface ExecParams {
	name: string;
	input: RunInput;
	sessionFile: string;
}

interface Exec {
	child: ChildProcess;
	message: Readable | undefined;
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
	input.llm.model,
	"--directory",
	MountTarget.directory,
	"--session",
	sessionFile,
	...(input.message === undefined ? [] : ["--message"]),
	...(input.llm.base_url === undefined
		? []
		: ["--base-url", input.llm.base_url]),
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
	"node",
	sessionEntry,
	...sessionArgumentListOf(input, sessionFile),
];

const pipeEvent = (child: ChildProcess, event: Writable | undefined): void => {
	const stdout = child.stdout;
	if (event === undefined || stdout === null) {
		return;
	}
	stdout.pipe(event, { end: false });
	const stopDiscard = finished(event, { readable: false }, () =>
		stdout.resume(),
	);
	child.once("close", () => stopDiscard());
};

const pipeMessage = (message: Readable, stdin: Writable): void => {
	stdin.on("error", () => undefined);
	message.on("error", () => stdin.end());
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
		stdio: [
			input.message === undefined ? "ignore" : "pipe",
			input.event === undefined ? "ignore" : "pipe",
			"pipe",
		],
		detached: true,
	});
	if (input.message !== undefined && child.stdin !== null) {
		pipeMessage(input.message, child.stdin);
	}
	pipeEvent(child, input.event);
	const closing = new Promise<Ended>((settle) => {
		let stderr = "";
		child.stderr?.setEncoding("utf8");
		child.stderr?.on("data", (chunk: string) => {
			stderr = tailOf(`${stderr}${chunk}`);
		});
		child.on("error", () => settle({ status: null, stderr }));
		child.on("close", (status) => settle({ status, stderr }));
	});
	return { child, message: input.message, closing };
};

const cutMessage = (exec: Exec): void => {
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

	async #run(input: RunInput): Promise<T> {
		await requireVariable(input.llm.variables, this.#params.image);
		if (this.#isStopRequested) {
			throw new AgentError(ErrorCode.promptStopped);
		}
		const exec = startExec({
			name: this.#params.name,
			input,
			sessionFile: this.#sessionFile,
		});
		this.#exec = exec;
		const ended = await exec.closing;
		cutMessage(exec);
		this.#exec = undefined;
		await flush(input.event);
		this.#requireSettled(ended);
		return this.#params.output.read(input.output ?? "");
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
