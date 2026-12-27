import { spawn } from "node:child_process";
import { z } from "zod";

const addressSchema = z.string().min(1);

const timeLimit = 30_000;

const interruptList = ["SIGHUP", "SIGINT", "SIGTERM"] as const;

const killGroup = (pid: number | undefined) => {
	if (pid === undefined) return;
	try {
		process.kill(-pid, "SIGKILL");
	} catch {
		return;
	}
};

const interrupt = (pid: number | undefined, signal: NodeJS.Signals) => {
	killGroup(pid);
	process.kill(process.pid, signal);
};

export const reachRepository = async (address: string): Promise<boolean> => {
	const checkedAddress = z.parse(addressSchema, address);
	const child = spawn("git", ["ls-remote", "--heads", "--", checkedAddress], {
		detached: true,
		env: { ...process.env, GIT_TERMINAL_PROMPT: "0" },
		stdio: "ignore",
	});
	const listener = interrupt.bind(undefined, child.pid);
	for (const signal of interruptList) process.once(signal, listener);
	const timer = setTimeout(killGroup, timeLimit, child.pid);
	const exitCode = await new Promise((done) => {
		child.once("error", done);
		child.once("exit", done);
	});
	clearTimeout(timer);
	for (const signal of interruptList) process.off(signal, listener);
	return exitCode === 0;
};
