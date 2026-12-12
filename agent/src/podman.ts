import { spawn } from "node:child_process";
import {
	ContainerError,
	defaultImage,
	ErrorCode,
	imageVariable,
	stopLimitSecond,
} from "@kanthord/contracts/src/v1/agent.ts";
import { stopEntry } from "./entry.ts";

export interface PodmanResult {
	status: number | null;
	stdout: string;
	stderr: string;
	isMissing: boolean;
}

interface SystemError {
	code: string;
}

export const labelKey = "io.kanthord.agent.name";
export const workerLabelKey = "io.kanthord.worker.id";
const missingReason = "ENOENT";

export const isSystemError = (error: unknown): error is SystemError =>
	error instanceof Error && "code" in error && typeof error.code === "string";

export const podman = (argumentList: string[]): Promise<PodmanResult> =>
	new Promise((settle) => {
		const child = spawn("podman", argumentList, {
			stdio: ["ignore", "pipe", "pipe"],
			detached: true,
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
		child.on("error", (error) =>
			settle({
				status: null,
				stdout,
				stderr,
				isMissing: isSystemError(error) && error.code === missingReason,
			}),
		);
		child.on("close", (status) =>
			settle({ status, stdout, stderr, isMissing: false }),
		);
	});

export interface PodmanByteResult {
	status: number | null;
	stdout: Buffer;
	stderr: string;
	isMissing: boolean;
}

export const podmanByte = (argumentList: string[]): Promise<PodmanByteResult> =>
	new Promise((settle) => {
		const child = spawn("podman", argumentList, {
			stdio: ["ignore", "pipe", "pipe"],
			detached: true,
		});
		const chunkList: Buffer[] = [];
		let stderr = "";
		child.stderr.setEncoding("utf8");
		child.stdout.on("data", (chunk: Buffer) => {
			chunkList.push(chunk);
		});
		child.stderr.on("data", (chunk: string) => {
			stderr += chunk;
		});
		child.on("error", (error) =>
			settle({
				status: null,
				stdout: Buffer.concat(chunkList),
				stderr,
				isMissing: isSystemError(error) && error.code === missingReason,
			}),
		);
		child.on("close", (status) =>
			settle({
				status,
				stdout: Buffer.concat(chunkList),
				stderr,
				isMissing: false,
			}),
		);
	});

export const lastLineOf = (text: string): string =>
	text.trim().split("\n").at(-1) ?? "";

const reasonOf = (result: PodmanResult): string =>
	result.isMissing ? "podman is not on the path" : lastLineOf(result.stderr);

export const unavailable = (result: PodmanResult): ContainerError =>
	new ContainerError(ErrorCode.engineUnavailable, {
		detail: { reason: reasonOf(result) },
	});

export const requireAnswer = (result: PodmanResult): PodmanResult => {
	if (result.isMissing || result.status === null || result.status > 1) {
		throw unavailable(result);
	}
	return result;
};

export const imageName = (): string =>
	(process.env[imageVariable] ?? "").trim() || defaultImage;

export const endSession = async (name: string): Promise<void> => {
	await podman(["exec", name, "node", stopEntry]);
};

export const removeLabeled = async (label: string): Promise<void> => {
	const result = requireAnswer(
		await podman(["ps", "--all", "--quiet", "--filter", `label=${label}`]),
	);
	const idList = result.stdout.split("\n").filter((id) => id !== "");
	if (idList.length === 0) {
		return;
	}
	requireAnswer(await podman(["rm", "--force", "--ignore", ...idList]));
};

export const removeContainer = async (name: string): Promise<void> => {
	await podman(["stop", "--time", String(stopLimitSecond), name]);
	await podman(["rm", "--force", "--ignore", name]);
};
