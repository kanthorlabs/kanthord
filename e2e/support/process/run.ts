import { spawn } from "node:child_process";
import { once } from "node:events";
import { text } from "node:stream/consumers";
import { z } from "zod";
import { childLimit } from "../limit.ts";

type ProgramParams = {
	cwd?: string;
	environment?: Record<string, string | undefined>;
	input?: string;
};

type ProgramResult = {
	status: number | null;
	signal: string | null;
	stdout: string;
	stderr: string;
};

const commandSchema = z.string().min(1);

const argumentListSchema = z.array(z.string());

const paramsSchema = z.strictObject({
	cwd: z.string().optional(),
	environment: z.record(z.string(), z.string().optional()).optional(),
	input: z.string().optional(),
});

const killGroup = (pid: number | undefined) => {
	if (pid === undefined) return;
	try {
		process.kill(-pid, "SIGKILL");
	} catch {
		return;
	}
};

const ignoreUnreadInput = (error: NodeJS.ErrnoException) => {
	if (error.code !== "EPIPE") throw error;
};

export const runProgram = async (
	command: string,
	argumentList: string[],
	params: ProgramParams = {},
): Promise<ProgramResult> => {
	const checkedCommand = z.parse(commandSchema, command);
	const checkedArgumentList = z.parse(argumentListSchema, argumentList);
	const checkedParams = z.parse(paramsSchema, params);
	const child = spawn(checkedCommand, checkedArgumentList, {
		cwd: checkedParams.cwd,
		env: checkedParams.environment,
		detached: true,
		timeout: childLimit,
		killSignal: "SIGKILL",
	});
	child.once("exit", () => killGroup(child.pid));
	child.stdin.on("error", ignoreUnreadInput);
	child.stdin.end(checkedParams.input);
	const [stdout, stderr, [status, signal]] = await Promise.all([
		text(child.stdout),
		text(child.stderr),
		once(child, "close"),
	]);
	return { status, signal, stdout, stderr };
};
