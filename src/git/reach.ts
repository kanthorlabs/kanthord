import { spawn } from "node:child_process";
import { z } from "zod";

const addressSchema = z.string().min(1);

const branchSchema = z.string().min(1);

const timeLimit = 30_000;

const noMatchCode = 2;

const interruptList = ["SIGHUP", "SIGINT", "SIGTERM"] as const;

export type BranchSearch = "found" | "absent" | "unreachable";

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

const listRemote = async (
	argumentList: string[],
	stdout: "pipe" | "ignore",
) => {
	const child = spawn("git", ["ls-remote", ...argumentList], {
		detached: true,
		env: { ...process.env, GIT_TERMINAL_PROMPT: "0" },
		stdio: ["ignore", stdout, "ignore"],
	});
	const chunkList: Buffer[] = [];
	child.stdout?.on("data", (chunk) => chunkList.push(chunk));
	const listener = interrupt.bind(undefined, child.pid);
	for (const signal of interruptList) process.once(signal, listener);
	const timer = setTimeout(killGroup, timeLimit, child.pid);
	const exitCode = await new Promise((done) => {
		child.once("error", done);
		child.once("close", done);
	});
	clearTimeout(timer);
	for (const signal of interruptList) process.off(signal, listener);
	return { exitCode, output: Buffer.concat(chunkList).toString("utf8") };
};

export const reachRepository = async (address: string): Promise<boolean> => {
	const checkedAddress = z.parse(addressSchema, address);
	const argumentList = ["--heads", "--", checkedAddress];
	const { exitCode } = await listRemote(argumentList, "ignore");
	return exitCode === 0;
};

export const findBranch = async (
	address: string,
	branch: string,
): Promise<BranchSearch> => {
	const checkedAddress = z.parse(addressSchema, address);
	const checkedBranch = z.parse(branchSchema, branch);
	const ref = `refs/heads/${checkedBranch}`;
	const argumentList = ["--exit-code", "--heads", "--", checkedAddress, ref];
	const { exitCode, output } = await listRemote(argumentList, "pipe");
	if (exitCode === noMatchCode) return "absent";
	if (exitCode !== 0) return "unreachable";
	const isNamed = output
		.split("\n")
		.some((line) => line.split("\t")[1] === ref);
	return isNamed ? "found" : "absent";
};
