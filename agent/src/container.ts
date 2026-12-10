import { type ChildProcess, execFile, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { join, resolve } from "node:path";
import {
	AgentError,
	ContainerError,
	defaultImage,
	ErrorCode,
	ExitCode,
	imageVariable,
	MountTarget,
	type RunInput,
	type StopInput,
	stopLimitSecond,
} from "@kanthord/contracts/src/v1/agent.ts";
import {
	type CheckedMount,
	checkedMountListOf,
	mountArgumentListOf,
} from "./mount.ts";
import { SessionStatus, writeText } from "./output.ts";
import {
	imageNameListOf,
	requireVariableList,
	variableArgumentListOf,
} from "./variable.ts";

interface PodmanResult {
	status: number | null;
	stdout: string;
	stderr: string;
	isMissing: boolean;
}

interface Attached {
	status: number | null;
	stderr: string;
}

interface RunState {
	name: string | undefined;
	isStopRequested: boolean;
	stopping: Promise<void> | undefined;
}

interface CreateParams {
	mountList: CheckedMount[];
}

interface SystemError {
	code: string;
}

const repository = resolve(import.meta.dirname, "..", "..");
const containerFile = join(repository, "agent", "Containerfile");
const ignoreFile = join(repository, "agent", "Containerfile.containerignore");
const labelKey = "io.kanthord.agent.name";
const anonymousPrefix = "kanthord-agent-";
const killedStatus = 137;
const stderrLimit = 1024 * 1024;
const memoryLimit = "1g";
const takenReason = "already in use";
const missingReason = "ENOENT";
const messageFlag = "--message";
const interactiveFlag = "--interactive";

const exitCodeBySessionStatus = new Map<number | null, ExitCode>([
	[SessionStatus.settled, ExitCode.settled],
	[SessionStatus.error, ExitCode.error],
]);

const runState: RunState = {
	name: undefined,
	isStopRequested: false,
	stopping: undefined,
};

const isSystemError = (error: unknown): error is SystemError =>
	error instanceof Error && "code" in error && typeof error.code === "string";

const statusOf = (error: Error | null): number | null => {
	if (error === null) {
		return 0;
	}
	return isSystemError(error) ? null : (Reflect.get(error, "code") ?? null);
};

const podman = (argumentList: string[]): Promise<PodmanResult> =>
	new Promise((settle) => {
		execFile(
			"podman",
			argumentList,
			{ encoding: "utf8" },
			(error, stdout, stderr) => {
				settle({
					status: statusOf(error),
					stdout,
					stderr,
					isMissing: isSystemError(error) && error.code === missingReason,
				});
			},
		);
	});

const lastLineOf = (text: string): string =>
	text.trim().split("\n").at(-1) ?? "";

const lastLineStartOf = (text: string): number =>
	text.lastIndexOf("\n", text.trimEnd().length - 1) + 1;

const tailOf = (text: string): string =>
	text.slice(Math.max(lastLineStartOf(text), text.length - stderrLimit));

const reasonOf = (result: PodmanResult): string =>
	result.isMissing ? "podman is not on the path" : lastLineOf(result.stderr);

const unavailable = (result: PodmanResult): ContainerError =>
	new ContainerError(ErrorCode.engineUnavailable, {
		detail: { reason: reasonOf(result) },
	});

const requireAnswer = (result: PodmanResult): PodmanResult => {
	if (result.isMissing || result.status === null || result.status > 1) {
		throw unavailable(result);
	}
	return result;
};

const imageName = (): string =>
	(process.env[imageVariable] ?? "").trim() || defaultImage;

const requireImage = async (image: string): Promise<void> => {
	const result = requireAnswer(await podman(["image", "exists", image]));
	if (result.status !== 0) {
		throw new ContainerError(ErrorCode.imageMissing, { detail: { image } });
	}
};

const requireNetwork = async (network: string | undefined): Promise<void> => {
	if (network === undefined) {
		return;
	}
	const result = requireAnswer(await podman(["network", "exists", network]));
	if (result.status !== 0) {
		throw new ContainerError(ErrorCode.networkUnknown, {
			detail: { network },
		});
	}
};

const modelOf = (input: RunInput): string =>
	`${input.model.provider}/${input.model.id}`;

const requireVariable = async (input: RunInput): Promise<void> => {
	if (input.variableList.length === 0) {
		return;
	}
	const result = requireAnswer(
		await podman([
			"image",
			"inspect",
			"--format",
			"{{json .Config.Env}}",
			imageName(),
		]),
	);
	requireVariableList(input.variableList, imageNameListOf(result.stdout));
};

const sessionArgumentListOf = (input: RunInput): string[] => [
	"--model",
	modelOf(input),
	"--models",
	MountTarget.modelFile,
	"--directory",
	MountTarget.directory,
	"--session",
	MountTarget.session,
	...(input.message ? [messageFlag] : []),
	"--",
	input.prompt,
];

const createArgumentListOf = (
	input: RunInput,
	name: string,
	params: CreateParams,
): string[] => [
	"create",
	"--rm",
	"--http-proxy=false",
	"--name",
	name,
	"--label",
	`${labelKey}=${input.name ?? ""}`,
	"--stop-timeout",
	String(stopLimitSecond),
	"--memory",
	memoryLimit,
	"--memory-swap",
	memoryLimit,
	...(input.message ? [interactiveFlag] : []),
	...(input.network === undefined ? [] : ["--network", input.network]),
	...mountArgumentListOf(params.mountList),
	...variableArgumentListOf(input.variableList),
	imageName(),
	...sessionArgumentListOf(input),
];

const create = async (
	input: RunInput,
	name: string,
	params: CreateParams,
): Promise<void> => {
	const result = await podman(createArgumentListOf(input, name, params));
	if (result.status === 0) {
		return;
	}
	if (!result.isMissing && result.stderr.includes(takenReason)) {
		throw new ContainerError(ErrorCode.nameTaken, {
			detail: { name: input.name },
		});
	}
	throw unavailable(result);
};

const stopContainer = async (name: string): Promise<void> => {
	await podman(["stop", "--time", String(stopLimitSecond), name]);
	await podman(["rm", "--force", "--ignore", name]);
};

const cutInput = (): void => {
	process.stdin.unpipe();
	process.stdin.pause();
};

const passInput = (child: ChildProcess, input: RunInput): void => {
	if (!input.message || child.stdin === null || runState.isStopRequested) {
		return;
	}
	child.stdin.on("error", () => undefined);
	process.stdin.pipe(child.stdin);
};

const requestStop = (): void => {
	runState.isStopRequested = true;
	cutInput();
	if (runState.name !== undefined) {
		runState.stopping ??= stopContainer(runState.name);
	}
};

const attach = (name: string, input: RunInput): Promise<Attached> =>
	new Promise((settle) => {
		const child = spawn("podman", ["start", "--attach", name], {
			stdio: [input.message ? "pipe" : "ignore", "inherit", "pipe"],
			detached: true,
		});
		passInput(child, input);
		let stderr = "";
		child.stderr?.setEncoding("utf8");
		child.stderr?.on("data", (chunk: string) => {
			stderr = tailOf(`${stderr}${chunk}`);
		});
		child.on("error", () => settle({ status: null, stderr }));
		child.on("close", (status) => settle({ status, stderr }));
	});

const exitCodeOf = async (
	attached: Attached,
	name: string,
): Promise<ExitCode> => {
	if (attached.status === killedStatus) {
		throw new ContainerError(ErrorCode.commandKilled, { detail: { name } });
	}
	const exitCode = exitCodeBySessionStatus.get(attached.status);
	if (exitCode === undefined) {
		throw new ContainerError(ErrorCode.engineUnavailable, {
			detail: { reason: lastLineOf(attached.stderr) },
		});
	}
	const errorLine = lastLineOf(attached.stderr);
	if (exitCode === ExitCode.error && errorLine !== "") {
		await writeText(process.stderr, errorLine);
	}
	return exitCode;
};

export const buildImage = (): Promise<number> =>
	new Promise((settle, refuse) => {
		const image = imageName();
		const child = spawn(
			"podman",
			[
				"build",
				"--tag",
				image,
				"--file",
				containerFile,
				"--ignorefile",
				ignoreFile,
				repository,
			],
			{ stdio: ["ignore", 2, 2] },
		);
		child.on("error", (error) =>
			refuse(
				new ContainerError(ErrorCode.engineUnavailable, {
					cause: error,
					detail: { reason: "podman is not on the path" },
				}),
			),
		);
		child.on("close", (status) => {
			if (status === 0) {
				settle(0);
				return;
			}
			refuse(new ContainerError(ErrorCode.imageMissing, { detail: { image } }));
		});
	});

export const runAgent = async (input: RunInput): Promise<number> => {
	process.on("SIGTERM", requestStop);
	process.on("SIGINT", requestStop);
	process.on("SIGHUP", requestStop);
	const mountList = checkedMountListOf(input);
	await requireImage(imageName());
	await requireVariable(input);
	await requireNetwork(input.network);
	const name = input.name ?? `${anonymousPrefix}${randomUUID()}`;
	await create(input, name, { mountList });
	runState.name = name;
	if (runState.isStopRequested) {
		await stopContainer(name);
		throw new AgentError(ErrorCode.promptStopped);
	}
	const attached = await attach(name, input);
	await runState.stopping;
	await podman(["rm", "--force", "--ignore", name]);
	return exitCodeOf(attached, name);
};

export const stopAgent = async (input: StopInput): Promise<number> => {
	const result = await podman([
		"ps",
		"--all",
		"--filter",
		`label=${labelKey}=${input.name}`,
		"--format",
		"{{.Names}}",
	]);
	if (result.status !== 0) {
		throw unavailable(result);
	}
	if (!result.stdout.split("\n").includes(input.name)) {
		throw new ContainerError(ErrorCode.nameUnknown, {
			detail: { name: input.name },
		});
	}
	await stopContainer(input.name);
	return 0;
};
