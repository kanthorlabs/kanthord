import { type ChildProcess, execFile, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { hangLimit, releaseTurn, takeTurn, waitStep } from "./slot.ts";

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
export const imageVariable = "KANTHORD_AGENT_IMAGE";
const repositoryHashLength = 12;
export const testImage = `kanthord-agent-test-${createHash("sha256")
	.update(repository)
	.digest("hex")
	.slice(0, repositoryHashLength)}`;
export const keyVariable = "ANTHROPIC_API_KEY";
const madeUpKey = "kanthord-made-up-key";
export const sessionEntryPath = "/kanthord/agent/src/session.ts";
export const stopLimit = 10_000;
const releaseSuffix = "release";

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

const startedList: ChildProcess[] = [];

export const endEveryStarted = (): void => {
	for (const child of startedList.splice(0)) {
		child.kill("SIGKILL");
	}
};

export const start = (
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
	startedList.push(child);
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

const unconnectedReason = "unable to connect to Podman socket";
const connectPauseList = [200, 400, 800, 1600];

const isUnconnected = (run: Run): boolean =>
	run.status !== 0 && run.stderr.includes(unconnectedReason);

const layerRaceReason = "layer not known";

const isRaced = (run: Run): boolean =>
	run.status !== 0 && run.stderr.includes(layerRaceReason);

const podmanOnce = (argumentList: string[]): Promise<Run> =>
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

export interface WaitParams {
	source?: AgentProcess;
}

const connectedPodman = async (argumentList: string[]): Promise<Run> => {
	let run = await podmanOnce(argumentList);
	for (const pause of connectPauseList) {
		if (!isUnconnected(run)) {
			return run;
		}
		await sleep(pause);
		run = await podmanOnce(argumentList);
	}
	return run;
};

export const podman = async (argumentList: string[]): Promise<Run> => {
	const run = await connectedPodman(argumentList);
	return isRaced(run) ? connectedPodman(argumentList) : run;
};

export class Wait {
	readonly #deadline = Date.now() + hangLimit;
	readonly #source: AgentProcess | undefined;
	#isClosed = false;
	#isLast = false;

	constructor(params: WaitParams = {}) {
		this.#source = params.source;
		void params.source?.result.then(() => {
			this.#isClosed = true;
		});
	}

	async next(): Promise<void> {
		if (this.#isLast) {
			throw new Error(
				`the process ended before the event came\n${this.#source?.output.stderr ?? ""}`,
			);
		}
		if (Date.now() > this.#deadline) {
			throw new Error(`no event within ${hangLimit} ms`);
		}
		this.#isLast = this.#isClosed;
		await sleep(waitStep);
	}
}

export const waitForFile = async (
	path: string,
	params: WaitParams = {},
): Promise<void> => {
	const wait = new Wait(params);
	while (!existsSync(path)) {
		await wait.next();
	}
};

export const endOf = async (agentProcess: AgentProcess): Promise<Run> => {
	const timer = new AbortController();
	try {
		return await Promise.race([
			agentProcess.result,
			sleep(hangLimit, undefined, { signal: timer.signal }).then(() => {
				agentProcess.child.kill("SIGKILL");
				throw new Error(
					`no end within ${hangLimit} ms\n${agentProcess.output.stderr}`,
				);
			}),
		]);
	} finally {
		timer.abort();
	}
};

export const releasePathOf = (marker: string): string =>
	`${marker}.${releaseSuffix}`;

export const holdCommandOf = (marker: string): string =>
	`touch ${marker} && until test -f ${releasePathOf(marker)}; do sleep 0.2; done`;

export const holdWhileCommandOf = (path: string): string =>
	`while [ -e "${path}" ]; do sleep 0.2; done`;

export const pauseCommandOf = (second: number): string => `sleep ${second}`;

export const letTimePass = (millisecond: number): Promise<void> =>
	sleep(millisecond);

export const releaseHold = (marker: string): void => {
	writeFileSync(releasePathOf(marker), "");
};

const imageTurn = "image";

const requireBuilt = (run: Run): Run => {
	if (run.status !== 0) {
		throw new Error(
			`agent image failed. The agent tests need a running Podman.\n${run.stderr}`,
		);
	}
	return run;
};

const connectedBuild = async (): Promise<Run> => {
	let run = await agent(["image"]);
	for (const pause of connectPauseList) {
		if (!isUnconnected(run)) {
			return run;
		}
		await sleep(pause);
		run = await agent(["image"]);
	}
	return run;
};

const racedBuild = async (): Promise<Run> => {
	const run = await connectedBuild();
	return isRaced(run) ? connectedBuild() : run;
};

export const buildImage = async (): Promise<Run> => {
	await takeTurn(imageTurn);
	try {
		return requireBuilt(await racedBuild());
	} finally {
		releaseTurn(imageTurn);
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
