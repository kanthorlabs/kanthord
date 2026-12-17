import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	renameSync,
	rmSync,
	statSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
	after,
	afterEach,
	beforeEach,
	type SuiteContext,
	type TestContext,
} from "node:test";
import {
	endEveryStarted,
	holdCommandOf,
	keyVariable,
	podman,
	type Run,
	repository,
	sessionEntryPath,
	uniqueId,
	waitForFile,
} from "./agent.ts";
import { takeAgentSlot } from "./slot.ts";

export interface StepUsage {
	input: number;
	output: number;
	cacheRead?: number;
	cacheWrite?: number;
}

export interface TextStep {
	text: string;
	usage?: StepUsage;
}

export interface ToolStep {
	tool: string;
	input: Record<string, unknown>;
	usage?: StepUsage;
}

export interface ToolListStep {
	toolList: ToolStep[];
	usage?: StepUsage;
}

export interface ErrorStep {
	status: number;
	error?: string;
	message?: string;
	release?: string;
}

export type Step = TextStep | ToolStep | ToolListStep | ErrorStep;

export interface StepMap {
	[key: string]: Step[];
}

export type Script = Step[] | StepMap;

export interface Sandbox {
	id: string;
	directory: string;
	network: string;
	fake: string;
	config: string;
	work: string;
	session: string;
	log: string;
}

export interface RunParams {
	prompt?: string;
	model?: string;
	variables?: string[];
	directory?: string;
	runOptionList?: string[];
}

const fakeFile = join(repository, "e2e", "fake", "model-provider.ts");
export const baseImage =
	"docker.io/library/node:24-bookworm-slim@sha256:f3690d9da7fcdea20facb2f14f08cbd0f6e442164d8b4bae44f11e850597b48f";
export const fakeModel = "anthropic/claude-sonnet-4-6:off";
const fakePort = 8080;
const keptRoot = join(tmpdir(), "kanthord-e2e-kept");
const keptAgeLimit = 259_200_000;

export const holdStepOf = (marker: string): Step => ({
	tool: "bash",
	input: { command: holdCommandOf(marker) },
});

const startFake = async (sandbox: Sandbox, script: Script): Promise<void> => {
	const data = join(sandbox.directory, "fake");
	mkdirSync(data);
	writeFileSync(join(data, "script.json"), JSON.stringify(script));
	const run = await podman([
		"run",
		"--detach",
		"--name",
		sandbox.fake,
		"--network",
		sandbox.network,
		"--volume",
		`${fakeFile}:/fake/model-provider.ts:ro`,
		"--volume",
		`${data}:/data`,
		baseImage,
		"node",
		"/fake/model-provider.ts",
		"--script",
		"/data/script.json",
		"--log",
		"/data/request.jsonl",
		"--port",
		String(fakePort),
	]);
	if (run.status !== 0) {
		throw new Error(`the fake did not start. ${run.stderr}`);
	}
	await waitForFile(sandbox.log);
};

export const containerListOn = async (sandbox: Sandbox): Promise<string[]> => {
	const run = await podman([
		"ps",
		"--all",
		"--filter",
		`network=${sandbox.network}`,
		"--format",
		"{{.Names}}",
	]);
	return run.stdout
		.split("\n")
		.filter((name) => name !== "" && name !== sandbox.fake);
};

export const isRunning = async (name: string): Promise<boolean> => {
	const run = await podman(["inspect", name, "--format", "{{.State.Running}}"]);
	return run.stdout.trim() === "true";
};

export const hasContainer = async (name: string): Promise<boolean> => {
	const run = await podman(["container", "exists", name]);
	return run.status === 0;
};

interface LeftSandbox {
	id: string;
	directory: string;
	madeAt: number;
}

const keeper = { isOn: false };
const leftList: LeftSandbox[] = [];
const startByTest = new Map<string, number>();

const dropLeft = (left: LeftSandbox): void => {
	leftList.splice(leftList.indexOf(left), 1);
	rmSync(left.directory, { recursive: true, force: true });
};

const keepLeft = (left: LeftSandbox): string => {
	const stamp = new Date(left.madeAt).toISOString().replaceAll(":", "-");
	const kept = join(keptRoot, `${stamp}-${left.id}`);
	mkdirSync(keptRoot, { recursive: true });
	leftList.splice(leftList.indexOf(left), 1);
	renameSync(left.directory, kept);
	return kept;
};

const ageOf = (path: string): number => {
	try {
		return Date.now() - statSync(path).mtimeMs;
	} catch {
		return 0;
	}
};

const pruneKept = (): void => {
	const pathList = (existsSync(keptRoot) ? readdirSync(keptRoot) : [])
		.map((name) => join(keptRoot, name))
		.filter((path) => ageOf(path) > keptAgeLimit);
	for (const path of pathList) {
		rmSync(path, { recursive: true, force: true });
	}
};

type HookContext = TestContext | SuiteContext;

const isPassed = (context: HookContext): boolean =>
	"passed" in context && context.passed === true;

const noteStart = (context: HookContext): void => {
	startByTest.set(context.fullName, Date.now());
};

const settleLeft = (context: HookContext): void => {
	const startedAt = startByTest.get(context.fullName) ?? 0;
	startByTest.delete(context.fullName);
	const ownList = isPassed(context)
		? []
		: leftList.filter((left) => left.madeAt >= startedAt);
	for (const left of ownList) {
		console.log(`${context.name}: a sandbox is kept in ${keepLeft(left)}`);
	}
	const oldestStart = Math.min(...startByTest.values());
	for (const left of leftList.filter((item) => item.madeAt < oldestStart)) {
		dropLeft(left);
	}
};

const dropEveryLeft = (): void => {
	for (const left of [...leftList]) {
		dropLeft(left);
	}
};

export const keepFailedSandbox = (): void => {
	keeper.isOn = true;
	pruneKept();
	beforeEach(noteStart);
	afterEach(settleLeft);
	after(dropEveryLeft);
	after(endEveryStarted);
};

const leaveSandbox = (left: LeftSandbox): void => {
	if (keeper.isOn) {
		leftList.push(left);
		return;
	}
	rmSync(left.directory, { recursive: true, force: true });
};

const removeSandbox = async (
	sandbox: Sandbox,
	madeAt: number,
): Promise<void> => {
	const run = await podman([
		"ps",
		"--all",
		"--quiet",
		"--filter",
		`network=${sandbox.network}`,
	]);
	const idList = run.stdout.split("\n").filter((id) => id !== "");
	if (idList.length > 0) {
		await podman(["rm", "--force", "--time", "0", ...idList]);
	}
	await podman(["network", "rm", "--force", sandbox.network]);
	leaveSandbox({ id: sandbox.id, directory: sandbox.directory, madeAt });
};

const sandboxPlaceOf = (directory: string): Sandbox => {
	const id = uniqueId();
	return {
		id,
		directory,
		network: `kanthord-test-${id}`,
		fake: `kanthord-fake-${id}`,
		config: join(directory, "config"),
		work: join(directory, "work"),
		session: join(directory, "session"),
		log: join(directory, "fake", "request.jsonl"),
	};
};

export type HeldSandbox = Sandbox & AsyncDisposable;

export class SandboxLease implements HeldSandbox {
	readonly id: string;
	readonly directory: string;
	readonly network: string;
	readonly fake: string;
	readonly config: string;
	readonly work: string;
	readonly session: string;
	readonly log: string;
	readonly #stack: AsyncDisposableStack;

	constructor(sandbox: Sandbox, stack: AsyncDisposableStack) {
		this.id = sandbox.id;
		this.directory = sandbox.directory;
		this.network = sandbox.network;
		this.fake = sandbox.fake;
		this.config = sandbox.config;
		this.work = sandbox.work;
		this.session = sandbox.session;
		this.log = sandbox.log;
		this.#stack = stack;
	}

	[Symbol.asyncDispose](): Promise<void> {
		return this.#stack.disposeAsync();
	}
}

export const sandboxOf = async (script: Script): Promise<HeldSandbox> => {
	await using stack = new AsyncDisposableStack();
	const slot = await takeAgentSlot();
	stack.defer(() => rmSync(slot, { recursive: true, force: true }));
	const sandbox = sandboxPlaceOf(
		mkdtempSync(join(tmpdir(), "kanthord-agent-")),
	);
	const madeAt = Date.now();
	stack.defer(() => removeSandbox(sandbox, madeAt));
	for (const path of [sandbox.config, sandbox.work, sandbox.session]) {
		mkdirSync(path);
	}
	await podman(["network", "create", "--internal", sandbox.network]);
	await startFake(sandbox, script);
	return new SandboxLease(sandbox, stack.move());
};

export const baseUrlOf = (sandbox: Sandbox): string =>
	`http://${sandbox.fake}:${fakePort}`;

export const sessionEntryIdOf = async (name: string): Promise<string> => {
	const run = await podman(["top", name, "pid", "args"]);
	const line = run.stdout
		.split("\n")
		.find((item) => item.includes(sessionEntryPath));
	const id = line?.trim().split(" ")[0] ?? "";
	if (id === "") {
		throw new Error(`no session entry in ${name}\n${run.stdout}`);
	}
	return id;
};

export const signalSessionEntry = async (
	name: string,
	signal: string,
): Promise<Run> =>
	podman([
		"exec",
		name,
		"sh",
		"-c",
		`kill -${signal} ${await sessionEntryIdOf(name)}`,
	]);

export const runArgumentList = (
	sandbox: Sandbox,
	params: RunParams = {},
): string[] => [
	"run",
	"--network",
	sandbox.network,
	"--model",
	params.model ?? fakeModel,
	"--base-url",
	baseUrlOf(sandbox),
	"--directory",
	params.directory ?? sandbox.work,
	"--session",
	sandbox.session,
	...(params.runOptionList ?? []),
	...(params.variables ?? [keyVariable]).flatMap((name) => ["--env", name]),
	params.prompt ?? "Do the task.",
];

export const sessionFileListOf = (sandbox: Sandbox): string[] =>
	readdirSync(sandbox.session).filter((name) => name.endsWith(".jsonl"));

export const fakeFileOf = (sandbox: Sandbox, name: string): string =>
	join(sandbox.directory, "fake", name);

export const foreverStep: Step = {
	tool: "bash",
	input: { command: "sleep infinity" },
};
