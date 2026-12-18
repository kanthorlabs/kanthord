import { spawn } from "node:child_process";
import { z } from "zod";

export interface Ran {
	status: number | null;
	stdout: string;
	stderr: string;
}

export const ProgramParams = z.object({
	env: z.record(z.string(), z.string().optional()).optional(),
	cwd: z.string().optional(),
	outputLimit: z.number().int().positive().optional(),
	signal: z.instanceof(AbortSignal).optional(),
});
export type ProgramParams = z.infer<typeof ProgramParams>;

const missingStatus = 127;

const tailOf = (text: string, limit: number | undefined): string =>
	limit === undefined ? text : text.slice(-limit);

export const runProgram = (
	command: string,
	argumentList: string[],
	params: ProgramParams = {},
): Promise<Ran> =>
	new Promise((settle) => {
		const child = spawn(command, argumentList, {
			stdio: ["ignore", "pipe", "pipe"],
			env: params.env ?? process.env,
			cwd: params.cwd,
			signal: params.signal,
		});
		const ran: Ran = { status: null, stdout: "", stderr: "" };
		child.stdout.setEncoding("utf8");
		child.stderr.setEncoding("utf8");
		child.stdout.on("data", (chunk: string) => {
			ran.stdout = tailOf(ran.stdout + chunk, params.outputLimit);
		});
		child.stderr.on("data", (chunk: string) => {
			ran.stderr = tailOf(ran.stderr + chunk, params.outputLimit);
		});
		child.on("error", (error) => {
			if (params.signal?.aborted === true) {
				return;
			}
			ran.stderr += error.message;
			ran.status = missingStatus;
		});
		child.on("close", (status) =>
			settle({ ...ran, status: ran.status ?? status }),
		);
	});

export const lastLineOf = (text: string): string =>
	text
		.split("\n")
		.map((line) => line.trim())
		.filter((line) => line !== "")
		.at(-1) ?? "";
