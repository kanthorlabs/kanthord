import { execFile, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import {
	AgentError,
	ContainerError,
	defaultImage,
	ErrorCode,
	ExitCode,
	imageVariable,
	type Mount,
	MountMode,
	MountTarget,
	type RunInput,
	type StopInput,
	stopLimitSecond,
} from "@kanthord/contracts/src/v1/agent.ts";
import { SessionStatus, write } from "./output.ts";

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

interface SystemError {
	code: string;
}

const repository = resolve(import.meta.dirname, "..", "..");
const containerFile = join(repository, "agent", "Containerfile");
const ignoreFile = join(repository, "agent", "Containerfile.containerignore");
const labelKey = "io.kanthord.agent.name";
const anonymousPrefix = "kanthord-agent-";
const killedStatus = 137;
const takenReason = "already in use";
const missingReason = "ENOENT";
const missingModelFileReason = "the models file does not exist";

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

const resolveMount = (mount: Mount): Mount => {
	const source = resolve(mount.source);
	if (!existsSync(source)) {
		throw new ContainerError(ErrorCode.mountSourceMissing, {
			detail: { source: mount.source },
		});
	}
	return { ...mount, source };
};

const modelOf = (input: RunInput): string =>
	`${input.model.provider}/${input.model.id}`;

const requireModelFile = (input: RunInput): void => {
	if (!existsSync(resolve(input.modelFile))) {
		throw new AgentError(ErrorCode.modelUnknown, {
			detail: { model: modelOf(input), reason: missingModelFileReason },
		});
	}
};

const sessionMountListOf = (input: RunInput): Mount[] => [
	{
		source: input.modelFile,
		target: MountTarget.modelFile,
		mode: MountMode.readOnly,
	},
	{
		source: input.directory,
		target: MountTarget.directory,
		mode: MountMode.readWrite,
	},
	{
		source: input.session,
		target: MountTarget.session,
		mode: MountMode.readWrite,
	},
];

const sessionArgumentListOf = (input: RunInput): string[] => [
	"--model",
	modelOf(input),
	"--models",
	MountTarget.modelFile,
	"--directory",
	MountTarget.directory,
	"--session",
	MountTarget.session,
	"--",
	input.prompt,
];

const createArgumentListOf = (input: RunInput, name: string): string[] => [
	"create",
	"--rm",
	"--http-proxy=false",
	"--name",
	name,
	"--label",
	`${labelKey}=${input.name ?? ""}`,
	"--stop-timeout",
	String(stopLimitSecond),
	...(input.network === undefined ? [] : ["--network", input.network]),
	...[...input.mountList, ...sessionMountListOf(input)]
		.map(resolveMount)
		.flatMap((mount) => [
			"--volume",
			`${mount.source}:${mount.target}:${mount.mode}`,
		]),
	imageName(),
	...sessionArgumentListOf(input),
];

const create = async (input: RunInput, name: string): Promise<void> => {
	const result = await podman(createArgumentListOf(input, name));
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

const requestStop = (): void => {
	runState.isStopRequested = true;
	if (runState.name !== undefined) {
		runState.stopping ??= stopContainer(runState.name);
	}
};

const attach = (name: string): Promise<Attached> =>
	new Promise((settle) => {
		const child = spawn("podman", ["start", "--attach", name], {
			stdio: ["ignore", "inherit", "pipe"],
			detached: true,
		});
		let stderr = "";
		child.stderr.setEncoding("utf8");
		child.stderr.on("data", (chunk: string) => {
			stderr += chunk;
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
	await write(process.stderr, attached.stderr);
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
	await requireImage(imageName());
	await requireNetwork(input.network);
	requireModelFile(input);
	const name = input.name ?? `${anonymousPrefix}${randomUUID()}`;
	await create(input, name);
	runState.name = name;
	if (runState.isStopRequested) {
		await stopContainer(name);
		throw new AgentError(ErrorCode.promptStopped);
	}
	const attached = await attach(name);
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
