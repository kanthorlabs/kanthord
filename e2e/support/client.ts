import { execFileSync } from "node:child_process";
import {
	existsSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	writeFileSync,
} from "node:fs";
import { basename, join, relative } from "node:path";
import type { SuiteContext, TestContext } from "node:test";
import {
	type AgentProcess,
	buildImage,
	type Run,
	releaseTurn,
	runContract,
	type Sandbox,
	type Step,
	startClient,
	takeTurn,
	Wait,
} from "./agent.ts";
import { takeLock } from "./lock.ts";

export interface TaskDraft {
	id: string;
	binding: string;
	verification: string[];
	name?: string;
}

export interface ClientSetup {
	root: string;
	client: string;
	config: string;
	remote: string;
}

export interface Runtime {
	version: number;
	status: number;
	worker_id?: string;
	visible_at?: number;
}

export interface Timing {
	heartbeat_period_second?: number;
	acquire_period_second?: number;
	lock_renew_second?: number;
	lock_window_second?: number;
	stop_limit_second?: number;
}

export interface ConfigParams {
	network: string;
	fake: string;
	timing?: Timing;
}

export interface FileEdit {
	path: string;
	edit: (text: string) => string;
}

export const keyVariable = "ANTHROPIC_API_KEY";
export const shortTiming: Timing = {
	heartbeat_period_second: 1,
	acquire_period_second: 1,
	lock_renew_second: 2,
	lock_window_second: 10,
};
const busyClientTurn = "busy-client";
export const gitIdentity = {
	name: "KanthorD",
	email: "kanthord@example.com",
};
export const outputPath = "/output/output.md";
export const requirement =
	"Write the file hello.txt at the top of the repository.";
export const criterion = "The file exists and the agent ran in the container.";
const commitCommand = "git add -A && git commit --quiet --message work";
const gitOptionList = [
	"-c",
	"user.name=kanthord",
	"-c",
	"user.email=kanthord@example.invalid",
	"-c",
	"init.defaultBranch=main",
];

export const finishedOutput = [
	"---",
	"version: 1",
	"---",
	"",
	"## Summary",
	"",
	"Wrote hello.txt.",
	"",
	"## Decision",
	"",
	"- two-way: The file is at the top of the repository.",
	"",
	"## Remaining",
	"",
	"## Blocker",
	"",
	"## Suggestion",
	"",
].join("\n");

export const bashStepOf = (command: string): Step => ({
	tool: "bash",
	input: { command },
});

export const commitStep: Step = bashStepOf(commitCommand);

export const helloStep: Step = {
	tool: "write",
	input: { path: "/work/hello.txt", content: "hello\n" },
};

export const outputStep: Step = {
	tool: "write",
	input: { path: outputPath, content: finishedOutput },
};

export const doneStep: Step = { text: "done" };

const git = (argumentList: string[]): string =>
	execFileSync("git", [...gitOptionList, ...argumentList], {
		encoding: "utf8",
		env: {
			PATH: process.env.PATH,
			GIT_CONFIG_NOSYSTEM: "1",
			GIT_CONFIG_GLOBAL: "/dev/null",
		},
	});

const makeRemote = (directory: string): string => {
	const seed = join(directory, "seed");
	const remote = join(directory, "remote.git");
	git(["init", "--quiet", seed]);
	writeFileSync(join(seed, "README.md"), "# Example\n");
	git(["-C", seed, "add", "README.md"]);
	git(["-C", seed, "commit", "--quiet", "--message", "first"]);
	git(["clone", "--quiet", "--bare", seed, remote]);
	return remote;
};

const taskRecordOf = (draft: TaskDraft): string =>
	[
		"---",
		"version: 1",
		`id: ${draft.id}`,
		`name: ${draft.name ?? `Task ${draft.id.slice(-2)}`}`,
		"label:",
		"  worker: coder",
		"bindings:",
		`  repository: '${draft.binding}'`,
		...(draft.verification.length === 0
			? ["verification: []"]
			: [
					"verification:",
					...draft.verification.map((command) => `  - '${command}'`),
				]),
		"---",
		"",
		"## Requirement",
		"",
		requirement,
		"",
		"## Criterion",
		"",
		criterion,
		"",
	].join("\n");

export const writeTask = (root: string, draft: TaskDraft): void => {
	const directory = join(root, "task", draft.id);
	mkdirSync(directory, { recursive: true });
	writeFileSync(join(directory, "record.md"), taskRecordOf(draft));
	writeFileSync(
		join(directory, "runtime.json"),
		`${JSON.stringify({ version: 1, status: 1, message: [] })}\n`,
	);
};

export const configOf = (params: ConfigParams): string =>
	JSON.stringify(
		{
			version: 1,
			directory: "client",
			mission: { kind: "file", root: "root" },
			llm: {
				model: "anthropic/claude-sonnet-4-6",
				variables: [keyVariable],
				base_url: `http://${params.fake}:8080`,
			},
			platform: { container: { network: params.network } },
			git: gitIdentity,
			worker: [{ kind: "coder", selector: { worker: "coder" } }],
			...(params.timing === undefined ? {} : { timing: params.timing }),
		},
		null,
		"\t",
	);

export const setupOf = (sandbox: Sandbox, timing?: Timing): ClientSetup => {
	const base = join(sandbox.directory, "setup");
	mkdirSync(base);
	const setup = {
		root: join(base, "root"),
		client: join(base, "client"),
		config: join(base, "client.json"),
		remote: makeRemote(base),
	};
	mkdirSync(setup.root);
	writeFileSync(
		setup.config,
		configOf({ network: sandbox.network, fake: sandbox.fake, timing }),
	);
	return setup;
};

export const fileBindingOf = (setup: ClientSetup): string =>
	`file://${setup.remote}#main`;

export const startRun = (setup: ClientSetup): AgentProcess =>
	startClient(["run", "--config", setup.config]);

export const lineListOf = (text: string): string[] =>
	text.split("\n").filter((line) => line !== "");

export const outcomeListOf = (result: Run): Record<string, string>[] =>
	lineListOf(result.stdout).map((line) => JSON.parse(line));

export const fileListOf = (directory: string): string[] =>
	existsSync(directory)
		? readdirSync(directory, { recursive: true, withFileTypes: true })
				.filter((entry) => entry.isFile())
				.map((entry) => relative(directory, join(entry.parentPath, entry.name)))
				.sort()
		: [];

const parentTableByTable: Record<string, string> = {
	execution: "task",
	evidence: "execution",
};

const recordDirectoryListOf = (root: string, table: string): string[] => {
	const parentTable = parentTableByTable[table];
	const parentList =
		parentTable === undefined
			? [root]
			: recordDirectoryListOf(root, parentTable);
	return parentList
		.flatMap((parent) =>
			(existsSync(join(parent, table)) ? readdirSync(join(parent, table)) : [])
				.filter((name) => name.startsWith(`${table}_`))
				.map((name) => join(parent, table, name)),
		)
		.sort((first, second) => (basename(first) < basename(second) ? -1 : 1));
};

export const recordPathListOf = (root: string, table: string): string[] =>
	recordDirectoryListOf(root, table).map((directory) =>
		join(directory, "record.md"),
	);

export const recordListOf = (root: string, table: string): string[] =>
	recordPathListOf(root, table).map((path) => readFileSync(path, "utf8"));

export const runtimePathOf = (root: string, taskId: string): string =>
	join(root, "task", taskId, "runtime.json");

export const runtimeOf = (root: string, taskId: string): Runtime =>
	JSON.parse(readFileSync(runtimePathOf(root, taskId), "utf8"));

export const errorOf = (record: string): string =>
	record.slice(record.indexOf("## Error") + "## Error".length).trim();

export const numberOf = (
	record: string,
	column: string,
): number | undefined => {
	const line = record
		.split("\n")
		.find((item) => item.startsWith(`${column}: `));
	return line === undefined ? undefined : Number(line.slice(column.length + 2));
};

export const textOf = (record: string, column: string): string | undefined =>
	record
		.split("\n")
		.find((item) => item.startsWith(`${column}: `))
		?.slice(column.length + 2);

export const validate = (root: string): Promise<Run> =>
	runContract(["validate", root]);

export const executionDirectoryOf = (setup: ClientSetup): string =>
	join(setup.client, "execution");

export const waitForMarker = async (
	setup: ClientSetup,
	name: string,
): Promise<string> => {
	const wait = new Wait();
	while (
		!fileListOf(executionDirectoryOf(setup)).some((path) =>
			path.endsWith(`/${name}`),
		)
	) {
		await wait.next();
	}
	return (
		fileListOf(executionDirectoryOf(setup)).find((path) =>
			path.endsWith(`/${name}`),
		) ?? ""
	);
};

export const sessionFileListIn = (setup: ClientSetup): string[] =>
	fileListOf(executionDirectoryOf(setup)).filter(
		(name) => name.includes("/session/") && name.endsWith(".jsonl"),
	);

export const editUnderLock = async (
	directory: string,
	fileEditList: FileEdit[],
): Promise<void> => {
	await using _lock = await takeLock(directory);
	for (const fileEdit of fileEditList) {
		const text = readFileSync(fileEdit.path, "utf8");
		writeFileSync(fileEdit.path, fileEdit.edit(text));
	}
};

export const takeBusyClientTurn = async (
	context: TestContext | SuiteContext,
): Promise<void> => {
	const start = Date.now();
	await buildImage();
	await takeTurn(busyClientTurn);
	console.log(
		`${context.name} waited ${Date.now() - start} ms for the busy client turn`,
	);
};

export const releaseBusyClientTurn = (): void => releaseTurn(busyClientTurn);
