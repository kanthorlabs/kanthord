import { type ChildProcess, spawn } from "node:child_process";
import { Text, TextList } from "@kanthord/contracts/src/text.ts";
import {
	RepositoryError,
	RepositoryErrorCode,
} from "@kanthord/contracts/src/v1/repository.ts";
import { redactSecret } from "@kanthord/contracts/src/v1/secret.ts";
import { z } from "zod";

export const Signal = z.instanceof(AbortSignal);

const GitResult = z.object({
	status: z.number(),
	stdout: z.string(),
	stderr: z.string(),
});
export type GitResult = z.infer<typeof GitResult>;

interface GitByteResult {
	status: number;
	stdout: Buffer;
	stderr: string;
}

const GitByteParams = z.object({ input: z.string(), signal: Signal });
export type GitByteParams = z.infer<typeof GitByteParams>;

export const allowedProtocol = "file";
const gitOptionList = [
	"-c",
	"protocol.allow=never",
	"-c",
	`protocol.${allowedProtocol}.allow=always`,
];

const gitEnvironment = (): NodeJS.ProcessEnv => ({
	PATH: process.env.PATH,
	HOME: process.env.HOME,
	GIT_CONFIG_NOSYSTEM: "1",
	GIT_CONFIG_GLOBAL: "/dev/null",
	GIT_TERMINAL_PROMPT: "0",
});

const stoppedReason = "the fetch was stopped";

const endGroup = (child: ChildProcess): void => {
	if (child.pid === undefined || child.exitCode !== null) {
		return;
	}
	try {
		process.kill(-child.pid, "SIGTERM");
	} catch {
		return;
	}
};

const runGit = (
	argumentList: string[],
	signal: AbortSignal | undefined,
): Promise<GitResult> =>
	new Promise((settle) => {
		if (signal?.aborted === true) {
			settle({ status: -1, stdout: "", stderr: stoppedReason });
			return;
		}
		const child = spawn("git", [...gitOptionList, ...argumentList], {
			stdio: ["ignore", "pipe", "pipe"],
			env: gitEnvironment(),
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
		child.on("error", () => settle({ status: -1, stdout, stderr }));
		child.on("close", (status) =>
			settle({ status: status ?? -1, stdout, stderr }),
		);
		signal?.addEventListener("abort", () => endGroup(child), { once: true });
	});

const runGitByte = (
	argumentList: string[],
	params: GitByteParams,
): Promise<GitByteResult> =>
	new Promise((settle) => {
		if (params.signal.aborted) {
			settle({ status: -1, stdout: Buffer.alloc(0), stderr: stoppedReason });
			return;
		}
		const child = spawn("git", [...gitOptionList, ...argumentList], {
			stdio: ["pipe", "pipe", "pipe"],
			env: gitEnvironment(),
			detached: true,
		});
		const chunkList: Buffer[] = [];
		let stderr = "";
		child.stderr.setEncoding("utf8");
		child.stdin.on("error", () => undefined);
		child.stdout.on("data", (chunk: Buffer) => {
			chunkList.push(chunk);
		});
		child.stderr.on("data", (chunk: string) => {
			stderr += chunk;
		});
		child.on("error", () =>
			settle({ status: -1, stdout: Buffer.concat(chunkList), stderr }),
		);
		child.on("close", (status) =>
			settle({
				status: status ?? -1,
				stdout: Buffer.concat(chunkList),
				stderr,
			}),
		);
		params.signal.addEventListener("abort", () => endGroup(child), {
			once: true,
		});
		child.stdin.end(params.input);
	});

export const git = (
	argumentList: string[],
	signal?: AbortSignal,
): Promise<GitResult> =>
	runGit(z.parse(TextList, argumentList), z.parse(Signal.optional(), signal));

export const gitByte = (
	argumentList: string[],
	params: GitByteParams,
): Promise<GitByteResult> =>
	runGitByte(z.parse(TextList, argumentList), z.parse(GitByteParams, params));

export const lastLineOf = (text: string): string =>
	z.parse(Text, text).trim().split("\n").at(-1) ?? "";

const fetchFailed = (result: GitResult): RepositoryError =>
	new RepositoryError(RepositoryErrorCode.fetchFailed, {
		detail: { reason: redactSecret(lastLineOf(result.stderr)) },
	});

export const requireGit = (result: GitResult): GitResult => {
	z.parse(GitResult, result);
	if (result.status !== 0) {
		throw fetchFailed(result);
	}
	return result;
};
