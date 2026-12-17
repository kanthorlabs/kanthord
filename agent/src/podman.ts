import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import { Text, TextList } from "@kanthord/contracts/src/text.ts";
import {
	ContainerError,
	defaultImage,
	ErrorCode,
	imageVariable,
	stopLimitSecond,
} from "@kanthord/contracts/src/v1/agent.ts";
import { z } from "zod";
import { CONNECT_PAUSE_MILLISECOND_LIST } from "./constant.ts";
import { nodeProgram, stopEntry } from "./entry.ts";

const PodmanResult = z.object({
	status: z.number().nullable(),
	stdout: z.string(),
	stderr: z.string(),
	isMissing: z.boolean(),
});
export type PodmanResult = z.infer<typeof PodmanResult>;

interface SystemError {
	code: string;
}

const Attempt = z.object({
	status: z.number().nullable(),
	stderr: z.string(),
	hasOutput: z.boolean(),
});
export type Attempt = z.infer<typeof Attempt>;

export const labelKey = "io.kanthord.agent.name";
export const workerLabelKey = "io.kanthord.worker.id";
const missingReason = "ENOENT";
const unconnectedStatus = 125;
const unconnectedReason = "unable to connect to Podman socket";

export const isUnconnected = (value: Attempt): boolean => {
	const attempt = z.parse(Attempt, value);
	return (
		attempt.status === unconnectedStatus &&
		!attempt.hasOutput &&
		attempt.stderr.includes(unconnectedReason)
	);
};

export const isSystemError = (error: unknown): error is SystemError => {
	const input = z.parse(z.unknown(), error);
	return (
		input instanceof Error && "code" in input && typeof input.code === "string"
	);
};

const runOnce = (input: string[]): Promise<PodmanResult> =>
	new Promise((settle) => {
		const child = spawn("podman", input, {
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

export const podman = async (argumentList: string[]): Promise<PodmanResult> => {
	const input = z.parse(TextList, argumentList);
	let result = await runOnce(input);
	for (const pause of CONNECT_PAUSE_MILLISECOND_LIST) {
		if (!isUnconnected({ ...result, hasOutput: result.stdout !== "" })) {
			return result;
		}
		await sleep(pause);
		result = await runOnce(input);
	}
	return result;
};

export interface PodmanByteResult {
	status: number | null;
	stdout: Buffer;
	stderr: string;
	isMissing: boolean;
}

const runByteOnce = (input: string[]): Promise<PodmanByteResult> =>
	new Promise((settle) => {
		const child = spawn("podman", input, {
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

export const podmanByte = async (
	argumentList: string[],
): Promise<PodmanByteResult> => {
	const input = z.parse(TextList, argumentList);
	let result = await runByteOnce(input);
	for (const pause of CONNECT_PAUSE_MILLISECOND_LIST) {
		if (!isUnconnected({ ...result, hasOutput: result.stdout.length > 0 })) {
			return result;
		}
		await sleep(pause);
		result = await runByteOnce(input);
	}
	return result;
};

export const lastLineOf = (text: string): string =>
	z.parse(Text, text).trim().split("\n").at(-1) ?? "";

const reasonOf = (result: PodmanResult): string =>
	result.isMissing ? "podman is not on the path" : lastLineOf(result.stderr);

export const unavailable = (result: PodmanResult): ContainerError =>
	new ContainerError(ErrorCode.engineUnavailable, {
		detail: { reason: reasonOf(z.parse(PodmanResult, result)) },
	});

export const requireAnswer = (result: PodmanResult): PodmanResult => {
	z.parse(PodmanResult, result);
	if (result.isMissing || result.status === null || result.status > 1) {
		throw unavailable(result);
	}
	return result;
};

export const imageName = (): string =>
	(process.env[imageVariable] ?? "").trim() || defaultImage;

export const endSession = async (name: string): Promise<void> => {
	await podman(["exec", z.parse(Text, name), nodeProgram, stopEntry]);
};

export const removeLabeled = async (label: string): Promise<void> => {
	const filter = z.parse(Text, label);
	const result = requireAnswer(
		await podman(["ps", "--all", "--quiet", "--filter", `label=${filter}`]),
	);
	const idList = result.stdout.split("\n").filter((id) => id !== "");
	if (idList.length === 0) {
		return;
	}
	requireAnswer(await podman(["rm", "--force", "--ignore", ...idList]));
};

export const removeContainer = async (name: string): Promise<void> => {
	const container = z.parse(Text, name);
	await podman([
		"rm",
		"--force",
		"--ignore",
		"--time",
		String(stopLimitSecond),
		container,
	]);
};
