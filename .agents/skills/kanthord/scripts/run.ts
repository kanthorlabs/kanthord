import { execFileSync, spawn } from "node:child_process";
import {
	appendFileSync,
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { basename, join } from "node:path";
import {
	config,
	createExecution,
	type Evidence,
	type Failure,
	projectList,
	readJson,
	readRecord,
	store,
	type TaskState,
	taskList,
	updateExecution,
	workerState,
	writeJson,
} from "./store.ts";

type Result = {
	command: string;
	exit_code: number;
	output: string;
	changed: boolean;
};

class Blocked extends Error {
	failure: Failure;
	constructor(code: string, message: string, detail = {}) {
		super(message);
		this.failure = { code, message, detail };
	}
}

const refuse = (reason: string): never => {
	console.error(`Refused: ${reason}`);
	process.exit(2);
};

const [projectName, taskName, flag, feedbackFile] = process.argv.slice(2);
if (!projectName || !taskName || (flag && flag !== "--feedback")) {
	refuse("use run.ts <project> <task> [--feedback <file>]");
}
const feedback = flag ? readFileSync(feedbackFile ?? "", "utf8") : null;

const project =
	projectList().find(({ record }) => record.name === projectName) ??
	refuse(`no project ${projectName}`);
const allTasks = taskList(project.path);
const task =
	allTasks.find(({ record }) => record.name === taskName) ??
	refuse(`no task ${taskName}`);
const { record } = task;
const stateFile = join(task.path, "state.json");

const repository =
	project.state.bindings.repository.find(
		(b: { name: string }) => b.name === record.bindings.repository.name,
	) ?? refuse("no such repository binding");
const llm =
	project.state.bindings.llm.find(
		(b: { name: string }) => b.name === record.bindings.llm.name,
	) ?? refuse("no such llm binding");
const { address, template_branch: templateBranch } = readRecord(
	join(store, "repository", repository.repository, "record.md"),
);
if (typeof templateBranch !== "string") {
	refuse(`repository ${repository.repository} has no template_branch`);
}
const target = record.bindings.repository.ref_target;
const verification: Record<string, string> = record.verification;
const regression: Record<string, string> = repository.regression;

const criterionKeys = [...record.body.matchAll(/^- \*\*([a-z0-9-]+)\*\*: \S/gm)]
	.map((match) => match[1])
	.sort();
const verificationKeys = Object.keys(verification).sort();
if (criterionKeys.join() !== verificationKeys.join()) {
	refuse(`criteria [${criterionKeys}] and commands [${verificationKeys}]`);
}
if (project.state.status !== "started") refuse("the project is not started");
for (const name of record.dependencies) {
	const status = allTasks.find((t) => t.record.name === name)?.state.status;
	if (status !== "completed") refuse(`dependency ${name} is ${status}`);
}
for (const [key, value] of Object.entries(record.labels)) {
	if (config.worker.labels?.[key] !== value) refuse(`label ${key}: ${value}`);
}
const ready = ["pending", "available"].includes(task.state.status);
if (feedback === null && !ready) refuse(`the task is ${task.state.status}`);
if (feedback === null && task.state.worker_id !== null) {
	refuse("worker_id is set, only a fresh start is supported");
}
if (feedback === null && task.state.available_at > Date.now()) {
	refuse("available_at has not passed");
}
if (feedback !== null && task.state.status !== "reviewing") {
	refuse(`feedback needs a reviewing task, this one is ${task.state.status}`);
}

const clone = join(workerState, "repository", `${repository.repository}.git`);
const worktree = join(workerState, "worktree", record.id);
const session = join(workerState, "session", record.id);
const branch: string = templateBranch
	.replaceAll("{type}", record.coding.type)
	.replaceAll("{project}", projectName)
	.replaceAll("{task}", taskName);
const [, amount, unit] =
	/^(\d+)([mh])$/.exec(record.limits_time) ?? refuse("limits_time");
const limitTime = Number(amount) * (unit === "h" ? 3_600_000 : 60_000);

const env: NodeJS.ProcessEnv = Object.fromEntries(
	Object.entries(process.env).filter(
		([key]) =>
			!/^(PI_|SSH_|GIT_|CLAUDE|ANTHROPIC|OPEN|AWS_|GH_|GITHUB_|NODE_|npm_)|TOKEN|SECRET|API_KEY/.test(
				key,
			),
	),
);

const git = (args: string[], extra: NodeJS.ProcessEnv = {}) =>
	execFileSync(
		"git",
		["-c", "core.hooksPath=/dev/null", "-c", "core.fsmonitor=false", ...args],
		{
			encoding: "utf8",
			maxBuffer: 1e9,
			stdio: ["ignore", "pipe", "pipe"],
			env: { ...process.env, GIT_DIR: clone, ...extra },
		},
	).trim();

const executionId: string =
	feedback === null
		? createExecution(task.path, record.id)
		: task.state.execution_id;
const log = join(workerState, "log", record.id, executionId);
mkdirSync(log, { recursive: true });
const temp = mkdtempSync("/private/tmp/kanthord-");
let child: ReturnType<typeof spawn> | null = null;

const note = (entry: Record<string, unknown>) => {
	const line = JSON.stringify({ at: new Date().toISOString(), ...entry });
	console.log(line);
	appendFileSync(join(log, "log.jsonl"), `${line}\n`);
};

const stopChild = () => {
	if (!child?.pid) return;
	try {
		process.kill(-child.pid, "SIGKILL");
	} catch {
		child = null;
	}
};

const stop = (reason: string) => {
	stopChild();
	note({ step: "stopped", reason });
	process.exit(1);
};

const writeState = (change: Partial<TaskState>, owner = executionId) => {
	const now: TaskState = readJson(stateFile);
	if (now.execution_id !== owner) stop("another execution holds the task");
	if (
		owner === executionId &&
		!["executing", "reviewing"].includes(now.status)
	) {
		stop(`the task became ${now.status}`);
	}
	writeJson(stateFile, { ...now, ...change, updated_at: Date.now() });
};

let usedTime = 0;
let usedRetry = 0;
let runningSince: number | null = null;
const used = () => usedTime + (runningSince ? Date.now() - runningSince : 0);
const left = () => limitTime - used();

const run = async (command: string[], cwd: string) => {
	runningSince = Date.now();
	const started = spawn(
		"sandbox-exec",
		[
			...["-D", `HOME=${homedir()}`, "-D", `WORKTREE=${worktree}`],
			...["-D", `SESSION=${session}`, "-D", `TEMP=${temp}`],
			...["-f", join(import.meta.dirname, "sandbox.sb"), ...command],
		],
		{
			cwd,
			env: { ...env, TMPDIR: temp, GH_TOKEN: "none", CI: "1" },
			stdio: ["ignore", "pipe", "pipe"],
			detached: true,
		},
	);
	child = started;
	let output = "";
	const add = (data: Buffer) => {
		output += data;
	};
	started.stdout.on("data", add);
	started.stderr.on("data", add);
	const timer = setTimeout(stopChild, Math.max(left(), 1));
	const exitCode = await new Promise<number>((done) => {
		started.on("close", (code) => done(code ?? 137));
	});
	clearTimeout(timer);
	stopChild();
	child = null;
	usedTime = used();
	runningSince = null;
	return { exit_code: exitCode, output };
};

const workEnv = {
	GIT_DIR: join(clone, "worktrees", basename(worktree)),
	GIT_WORK_TREE: worktree,
	GIT_INDEX_FILE: join(temp, "hash.index"),
};
const treeHash = () => {
	git(["read-tree", base], workEnv);
	git(["add", "-A"], workEnv);
	return git(["write-tree"], workEnv);
};

const commandList = {
	...verification,
	...Object.fromEntries(
		Object.entries(regression).map(([key, value]) => [
			`regression.${key}`,
			value,
		]),
	),
};

const verify = async (name: string) => {
	const result: Record<string, Result> = {};
	for (const [key, command] of Object.entries(commandList)) {
		const before = treeHash();
		const ran = await run(["sh", "-c", command], worktree);
		result[key] = { command, ...ran, changed: treeHash() !== before };
	}
	writeJson(join(log, `${Date.now()}-${name}.json`), result);
	const evidence: Evidence = Object.fromEntries(
		Object.entries(result).map(([key, value]) => [
			key,
			{ exit_code: value.exit_code, output: value.output.slice(-4096) },
		]),
	);
	updateExecution(task.path, executionId, { evidence });
	note({
		step: name,
		result: Object.fromEntries(
			Object.entries(result).map(([key, value]) => [key, value.exit_code]),
		),
	});
	return result;
};

const keysWhere = (
	result: Record<string, Result>,
	match: (key: string, value: Result) => boolean,
) =>
	Object.entries(result)
		.filter(([key, value]) => match(key, value))
		.map(([key]) => key);

const checkTime = (evidence: string[]) => {
	if (left() > 0) return;
	throw new Blocked(
		"error.execution.limit.time",
		`The limit of ${record.limits_time} ran out.`,
		{ evidence },
	);
};

const fetchRepository = () => {
	const cloned = existsSync(clone);
	try {
		if (!cloned) {
			git(["init", "--quiet", "--bare", clone], { GIT_DIR: undefined });
			git(["remote", "add", "origin", address]);
		}
		git(["fetch", "--quiet", "--prune", "origin"]);
	} catch (error) {
		throw new Blocked(
			`error.repository.${cloned ? "fetch" : "clone"}.failed`,
			String(error).slice(0, 500),
		);
	}
};

const createWorktree = () => {
	rmSync(worktree, { recursive: true, force: true });
	git(["worktree", "prune"]);
	git(["worktree", "add", "--quiet", "--force", "-B", branch, worktree, base]);
	mkdirSync(session, { recursive: true });
};

const setup = async () => {
	for (const command of repository.setup) {
		const ran = await run(["sh", "-c", command], worktree);
		checkTime([]);
		if (ran.exit_code === 0) continue;
		const { exit_code } = ran;
		const evidence = { setup: { exit_code, output: ran.output.slice(-4096) } };
		updateExecution(task.path, executionId, { evidence });
		throw new Blocked(
			"error.repository.setup.failed",
			`\`${command}\` failed.`,
			{
				command,
				exit_code,
			},
		);
	}
};

const prepare = async () => {
	createWorktree();
	await setup();
	const result = await verify("prepare");
	checkTime([]);
	const changed = keysWhere(result, (_, value) => value.changed);
	const failed = keysWhere(
		result,
		(key, value) => key.startsWith("regression.") && value.exit_code !== 0,
	);
	const passed = keysWhere(
		result,
		(key, value) => !key.startsWith("regression.") && value.exit_code === 0,
	);
	if (changed.length > 0) {
		throw new Blocked(
			"error.execution.verification.changed_files",
			"A command changed files while it checked the work.",
			{ evidence: changed },
		);
	}
	if (failed.length > 0) {
		throw new Blocked(
			"error.repository.regression.already_failed",
			"A regression command fails before the work.",
			{ evidence: failed },
		);
	}
	if (passed.length > 0) {
		throw new Blocked(
			"error.task.verification.already_passed",
			"The command of a Criterion passes before the work.",
			{ evidence: passed },
		);
	}
};

const bullets = (commands: Record<string, string>) =>
	Object.entries(commands)
		.map(([key, command]) => `- ${key}: \`${command}\``)
		.join("\n");

const firstPrompt = () =>
	[
		"Do the task below in the current directory. It is a git worktree made for this task. Write the tests that the verification commands name. Do not commit, push or switch branches. When you stop, every verification and regression command runs, and you get the output of each one that fails.",
		record.body,
		`## Verification\n\n${bullets(verification)}`,
		`## Regression\n\n${bullets(regression)}`,
	].join("\n\n");

const repairPrompt = (result: Record<string, Result>, failed: string[]) =>
	[
		"These commands fail. Fix the work, not the commands.",
		...failed.map((key) => {
			const { command, exit_code, output, changed } = result[key] as Result;
			const reason = changed
				? "changes files while it checks the work, which is not allowed"
				: `exits with ${exit_code}`;
			return `## ${key}\n\n\`${command}\` ${reason}:\n\n\`\`\`\n${output.slice(-16_000)}\n\`\`\``;
		}),
	].join("\n\n");

const agent = async (prompt: string) => {
	appendFileSync(join(log, "prompt.md"), `${prompt}\n\n`);
	const ran = await run(
		[
			...["pi", "-p", "--mode", "json", "--model", llm.model],
			...["--session-dir", session, "--session-id", executionId],
			...["-ne", "-ns", "-np", "--no-mcp", "--no-approve", "--offline", prompt],
		],
		worktree,
	);
	appendFileSync(join(log, "pi.jsonl"), ran.output);
	const messages = ran.output.split("\n").flatMap((line) => {
		if (!line.startsWith('{"type":"message_end"')) return [];
		const { message } = JSON.parse(line);
		return message.role === "assistant" ? [message] : [];
	});
	const last = messages.at(-1);
	const text = (last?.content ?? [])
		.flatMap((part: { type: string; text: string }) =>
			part.type === "text" ? [part.text] : [],
		)
		.join("\n");
	appendFileSync(join(log, "message.md"), `${text}\n\n`);
	note({
		step: "agent",
		exit_code: ran.exit_code,
		stop_reason: last?.stopReason ?? null,
		turns: messages.length,
		cost: Number(
			messages
				.reduce((sum, m) => sum + (m.usage?.cost?.total ?? 0), 0)
				.toFixed(3),
		),
	});
	checkTime([]);
	if (ran.exit_code === 0 && last?.stopReason === "stop") return;
	throw new Blocked(
		"error.agent.provider.failed",
		(last?.errorMessage ?? ran.output.slice(-300)) ||
			"The model did not answer.",
	);
};

const execute = async (firstText: string) => {
	let prompt = firstText;
	for (;;) {
		await agent(prompt);
		const result = await verify(`verify-${usedRetry}`);
		const failed = keysWhere(
			result,
			(_, value) => value.exit_code !== 0 || value.changed,
		);
		if (failed.length === 0) return;
		checkTime(failed);
		if (usedRetry >= record.limits_retry) {
			throw new Blocked(
				"error.execution.limit.retry",
				`${failed.length} of ${Object.keys(result).length} commands still fail after ${usedRetry} retries.`,
				{ evidence: failed },
			);
		}
		usedRetry += 1;
		writeState({ used_retry: usedRetry, used_time: used() });
		prompt = repairPrompt(result, failed);
	}
};

const saveDiff = () => {
	if (!existsSync(worktree)) return;
	const tree = treeHash();
	writeFileSync(join(log, "change.diff"), `${git(["diff", base, tree])}\n`);
	return tree;
};

const lease = () => Date.now() + 5 * 60_000;
writeState(
	{
		status: "executing",
		worker_id: config.worker.name,
		execution_id: executionId,
		available_at: lease(),
		...(feedback === null ? {} : { used_time: 0, used_retry: 0 }),
	},
	task.state.execution_id,
);
usedTime = feedback === null ? task.state.used_time : 0;
usedRetry = feedback === null ? task.state.used_retry : 0;
const tick = setInterval(
	() => writeState({ available_at: lease(), used_time: used() }),
	60_000,
);
process.on("SIGINT", () => stop("interrupted"));
process.on("SIGTERM", () => stop("interrupted"));

let base = "";
let failure: Failure | null = null;
let tree: string | undefined;
try {
	fetchRepository();
	base =
		feedback === null
			? git(["rev-parse", `refs/remotes/origin/${target}`])
			: git([
					"merge-base",
					`refs/remotes/origin/${target}`,
					`refs/remotes/origin/${branch}`,
				]);
	note({ step: "claim", execution_id: executionId, base });
	if (feedback === null) await prepare();
	await execute(
		feedback === null
			? firstPrompt()
			: `A reviewer read your work and answers:\n\n${feedback}`,
	);
	tree = saveDiff();
} catch (error) {
	failure =
		error instanceof Blocked
			? error.failure
			: {
					code: "error.worker.execution.unexpected",
					message: String(error).split("\n")[0] ?? "",
					detail: {},
				};
	note({
		step: "blocked",
		error: failure,
		stack: error instanceof Blocked ? undefined : (error as Error).stack,
	});
	if (base) saveDiff();
}
clearInterval(tick);
updateExecution(task.path, executionId, { error: failure });
writeState({
	used_time: used(),
	used_retry: usedRetry,
	...(failure ? { status: "blocked" } : {}),
});
rmSync(temp, { recursive: true, force: true });
note({
	step: "end",
	status: failure ? "blocked" : "verified",
	used_retry: usedRetry,
	minutes: Number((used() / 60_000).toFixed(1)),
	...(failure ? {} : { base, tree, branch, clone }),
	log,
});
process.exitCode = failure ? 1 : 0;
