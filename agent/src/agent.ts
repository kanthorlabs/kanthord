import { type ChildProcess, spawn } from "node:child_process";
import { finished, type Readable, type Writable } from "node:stream";
import { setTimeout as sleep } from "node:timers/promises";
import {
	AgentError,
	ContainerError,
	ErrorCode,
	MountTarget,
	stopLimitSecond,
} from "@kanthord/contracts/src/v1/agent.ts";
import { type Agent, RunInput } from "@kanthord/contracts/src/v1/platform.ts";
import { sessionEntry } from "./entry.ts";
import { checkedOf, errorOfLine } from "./error.ts";
import { SessionStatus } from "./output.ts";
import { endSession, lastLineOf, podman, requireAnswer } from "./podman.ts";
import {
	imageNameListOf,
	requireVariableList,
	variableArgumentListOf,
} from "./variable.ts";

export type ReadOutput<T> = (location: string | undefined) => Promise<T>;

export interface ContainerAgentParams<T> {
	name: string;
	image: string;
	read: ReadOutput<T>;
}

export const readNothing: ReadOutput<undefined> = async () => undefined;

interface Ended {
	status: number | null;
	stderr: string;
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

const sessionArgumentListOf = (input: RunInput): string[] => [
	"--model",
	input.llm.model,
	"--directory",
	MountTarget.directory,
	"--session",
	MountTarget.session,
	...(input.message === undefined ? [] : ["--message"]),
	...(input.llm.base_url === undefined
		? []
		: ["--base-url", input.llm.base_url]),
	"--",
	input.prompt,
];

const execArgumentListOf = (name: string, input: RunInput): string[] => [
	"exec",
	...(input.message === undefined ? [] : ["--interactive"]),
	...variableArgumentListOf(input.llm.variables),
	name,
	"node",
	sessionEntry,
	...sessionArgumentListOf(input),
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

const startExec = (name: string, input: RunInput): Exec => {
	const child = spawn("podman", execArgumentListOf(name, input), {
		stdio: [
			input.message === undefined ? "ignore" : "pipe",
			input.event === undefined ? "ignore" : "pipe",
			"pipe",
		],
		detached: true,
	});
	if (input.message !== undefined && child.stdin !== null) {
		child.stdin.on("error", () => undefined);
		input.message.pipe(child.stdin);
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
	#isStopRequested = false;
	#exec: Exec | undefined;
	#stopping: Promise<void> | undefined;

	constructor(params: ContainerAgentParams<T>) {
		this.#params = params;
	}

	start(): Promise<void> {
		return Promise.resolve();
	}

	async run(value: RunInput): Promise<T> {
		const input = checkedOf(RunInput, value);
		await requireVariable(input.llm.variables, this.#params.image);
		if (this.#isStopRequested) {
			throw new AgentError(ErrorCode.promptStopped);
		}
		const exec = startExec(this.#params.name, input);
		this.#exec = exec;
		const ended = await exec.closing;
		cutMessage(exec);
		this.#exec = undefined;
		await flush(input.event);
		this.#requireSettled(ended);
		return this.#params.read(input.output);
	}

	async stop(): Promise<void> {
		this.#isStopRequested = true;
		this.#stopping ??= this.#end();
		await this.#stopping;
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
