import { execFile } from "node:child_process";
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
const missingReason = "ENOENT";

export const isSystemError = (error: unknown): error is SystemError =>
	error instanceof Error && "code" in error && typeof error.code === "string";

const statusOf = (error: Error | null): number | null => {
	if (error === null) {
		return 0;
	}
	return isSystemError(error) ? null : (Reflect.get(error, "code") ?? null);
};

export const podman = (argumentList: string[]): Promise<PodmanResult> =>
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

export const removeContainer = async (name: string): Promise<void> => {
	await podman(["stop", "--time", String(stopLimitSecond), name]);
	await podman(["rm", "--force", "--ignore", name]);
};
