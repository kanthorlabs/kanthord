import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
	chmodSync,
	existsSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	writeFileSync,
} from "node:fs";
import { delimiter, join, relative } from "node:path";
import { type Run, runClient, runContract, sessionEntryPath } from "./agent.ts";
import { recordListOf } from "./client.ts";
import type { Sandbox, Step } from "./sandbox.ts";
import { privateKeyHead, privateKeyTail } from "./secret-case.ts";
import {
	type ContentBlock,
	completeLineListOf,
	partListOf,
	type Request,
	requestListOf,
} from "./transcript.ts";

interface FakePodman {
	seen: string;
	env: Record<string, string>;
}

interface TaskDraft {
	id: string;
	binding: string;
	verification: string[];
}

export interface ClientSetup {
	root: string;
	client: string;
	config: string;
	remote: string;
}

interface ConfigParams {
	network?: string;
	override?: Record<string, unknown>;
	name?: string;
}

export interface ConfigCase {
	override: Record<string, unknown>;
	text?: string;
	file: string;
	line: string;
}

interface TimingCase {
	timing: unknown;
	path: string[];
}

interface OutputText {
	summary: string;
	remaining: string;
	blocker: string;
}

export const clientRunLimit = 1;
export const firstTaskId = "task_01M97XEYRA9D1B7D0JV2Y94541";
export const secondTaskId = "task_01M97XEYRA9D1B7D0JV2Y94542";
export const thirdTaskId = "task_01M97XEYRA9D1B7D0JV2Y94543";
export const fourthTaskId = "task_01M97XEYRA9D1B7D0JV2Y94544";
export const fifthTaskId = "task_01M97XEYRA9D1B7D0JV2Y94545";
export const requirement =
	"Write the file hello.txt at the top of the repository.";
export const criterion = "The file exists and the agent ran in the container.";
export const helloCommand = "test -f hello.txt";
export const markerCommand = "test -f /tmp/agent-marker";
export const outputPath = "/output/output.md";
const keyVariable = "ANTHROPIC_API_KEY";
export const gitIdentity = { name: "KanthorD", email: "kanthord@example.com" };
export const commitCommand = "git add -A && git commit --quiet --message work";
export const outputSendBack =
	"The output file /output/output.md does not follow its form.";
export const stateSendBack =
	"The working directory /work holds changes that are not committed.";
export const lineSeparator = "\u2028";
export const timingCaseList: TimingCase[] = [
	{ timing: [], path: [] },
	{ timing: { extra: 1 }, path: ["extra"] },
	{ timing: { heartbeat_period_second: 0 }, path: ["heartbeat_period_second"] },
	{
		timing: { heartbeat_period_second: 21 },
		path: ["heartbeat_period_second"],
	},
	{ timing: { acquire_period_second: 1.5 }, path: ["acquire_period_second"] },
	{ timing: { acquire_period_second: 3601 }, path: ["acquire_period_second"] },
	{ timing: { lock_renew_second: "10" }, path: ["lock_renew_second"] },
	{ timing: { lock_window_second: 3601 }, path: ["lock_window_second"] },
	{ timing: { lock_window_second: 29 }, path: ["lock_renew_second"] },
	{
		timing: { lock_renew_second: 2, lock_window_second: 5 },
		path: ["lock_renew_second"],
	},
	{ timing: { stop_limit_second: -1 }, path: ["stop_limit_second"] },
	{ timing: { stop_limit_second: 3601 }, path: ["stop_limit_second"] },
];
export const keyMark = "redacted.secret.private_key";
export const keyBodyList = ["first", "second"].map((word) =>
	Buffer.from(`the ${word} body line of a key `.repeat(3))
		.toString("base64")
		.slice(0, 64),
);
export const keyText = [
	"The key follows.",
	privateKeyHead,
	...keyBodyList,
	privateKeyTail,
	"",
].join("\n");
const gitOptionList = [
	"-c",
	"user.name=kanthord",
	"-c",
	"user.email=kanthord@example.invalid",
	"-c",
	"init.defaultBranch=main",
];

export const outputOf = (text: OutputText): string =>
	[
		"---",
		"version: 1",
		"---",
		"",
		"## Summary",
		"",
		text.summary,
		"",
		"## Decision",
		"",
		"- two-way: The file is at the top of the repository.",
		"",
		"## Remaining",
		"",
		...(text.remaining === "" ? [] : [text.remaining, ""]),
		"## Blocker",
		"",
		...(text.blocker === "" ? [] : [text.blocker, ""]),
		"## Suggestion",
		"",
	].join("\n");

export const finishedOutput = outputOf({
	summary: "Wrote hello.txt.",
	remaining: "",
	blocker: "",
});

export const brokenOutput = [
	"---",
	"version: 1",
	"---",
	"",
	"## Summary",
	"",
	"## Claim",
	"",
	"The file is written.",
	"",
].join("\n");

export const commitStep: Step = {
	tool: "bash",
	input: { command: commitCommand },
};

export const helloStep: Step = {
	tool: "write",
	input: { path: "/work/hello.txt", content: "hello\n" },
};

export const outputStepOf = (content: string): Step => ({
	tool: "write",
	input: { path: outputPath, content },
});

export const bashStepOf = (command: string): Step => ({
	tool: "bash",
	input: { command },
});

export const doneStep: Step = { text: "done" };

export const orphanStepOf = (branch: string): Step =>
	bashStepOf(
		`git checkout --quiet --orphan ${branch} && git commit --quiet --all --message x`,
	);

export const workStepList: Step[] = [
	helloStep,
	commitStep,
	{ tool: "bash", input: { command: "touch /tmp/agent-marker" } },
	{ tool: "write", input: { path: outputPath, content: finishedOutput } },
	{ text: "done" },
];

export const git = (argumentList: string[]): string =>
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
		`name: Task ${draft.id.slice(-2)}`,
		"label:",
		"  worker: coder",
		"bindings:",
		`  repository: '${draft.binding}'`,
		...(draft.verification.length === 0
			? ["verification: []"]
			: [
					"verification:",
					...draft.verification.map((command) => `  - ${command}`),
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

export const configOf = (sandbox: Sandbox, params: ConfigParams): string => {
	const config = {
		version: 1,
		directory: "client",
		mission: { kind: "file", root: "root" },
		llm: {
			model: "anthropic/claude-sonnet-4-6",
			thinking: "off",
			variables: [keyVariable],
			base_url: `http://${sandbox.fake}:8080`,
		},
		platform: { container: { network: params.network ?? sandbox.network } },
		git: gitIdentity,
		worker: [{ kind: "coder", selector: { worker: "coder" } }],
		...params.override,
	};
	return JSON.stringify(config, null, "\t");
};

export const setupOf = (
	sandbox: Sandbox,
	params: ConfigParams = {},
): ClientSetup => {
	const base = join(sandbox.directory, params.name ?? "setup");
	mkdirSync(base);
	const setup = {
		root: join(base, "root"),
		client: join(base, "client"),
		config: join(base, "client.json"),
		remote: makeRemote(base),
	};
	mkdirSync(setup.root);
	writeFileSync(setup.config, configOf(sandbox, params));
	return setup;
};

export const fileBindingOf = (setup: ClientSetup): string =>
	`file://${setup.remote}#main`;

export const run = (setup: ClientSetup): Promise<Run> =>
	runClient(["run", "--config", setup.config]);

export const unconnectedLine =
	"Error: unable to connect to Podman socket: failed to connect: ssh: handshake failed: EOF";
const droppedFile = "dropped.log";
export const sessionCommand = "session";
export const removeCommand = "rm";
const fakePodmanScript = [
	"#!/bin/sh",
	"name=$1",
	'case " $* " in',
	`*" ${sessionEntryPath} "*) name=${sessionCommand} ;;`,
	"esac",
	"key=$(printf '%s\\n' \"$@\" | cksum | cut -d' ' -f1)",
	'if [ "$FAKE_PODMAN_DROP" = always ] || [ "$FAKE_PODMAN_DROP" = "$name" ] || mkdir "$FAKE_PODMAN_SEEN/$key" 2>/dev/null; then',
	`\tprintf '%s\\n' "$name" >> "$FAKE_PODMAN_SEEN/${droppedFile}"`,
	`\techo "${unconnectedLine}" >&2`,
	"\texit 125",
	"fi",
	'PATH="$FAKE_PODMAN_PATH" exec podman "$@"',
	"",
].join("\n");

export const fakePodmanOf = (sandbox: Sandbox): FakePodman => {
	const bin = join(sandbox.directory, "podman-bin");
	const seen = join(sandbox.directory, "podman-seen");
	mkdirSync(bin);
	mkdirSync(seen);
	writeFileSync(join(bin, "podman"), fakePodmanScript);
	chmodSync(join(bin, "podman"), 0o755);
	return {
		seen,
		env: {
			PATH: `${bin}${delimiter}${process.env.PATH}`,
			FAKE_PODMAN_PATH: process.env.PATH ?? "",
			FAKE_PODMAN_SEEN: seen,
		},
	};
};

export const droppedListOf = (fake: FakePodman): string[] =>
	existsSync(join(fake.seen, droppedFile))
		? completeLineListOf(readFileSync(join(fake.seen, droppedFile), "utf8"))
		: [];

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

export const statusOf = (root: string, taskId: string): number =>
	JSON.parse(readFileSync(join(root, "task", taskId, "runtime.json"), "utf8"))
		.status;

export const errorOf = (record: string): string =>
	record.slice(record.indexOf("## Error") + "## Error".length).trim();

export const verificationListOf = (root: string): string[] =>
	recordListOf(root, "evidence").filter((record) =>
		record.includes("\nverification:\n"),
	);

export const validate = async (root: string): Promise<string> => {
	const result = await runContract(["validate", root]);
	assert.equal(result.status, 0, result.stderr);
	return result.stdout;
};

export const userTextListOf = (request: Request | undefined): string[] =>
	partListOf(request)
		.filter((part) => part.role === "user" && part.type === "text")
		.map((part) => part.text);

export const assistantTextListOf = (request: Request | undefined): string[] =>
	partListOf(request)
		.filter((part) => part.role === "assistant" && part.type === "text")
		.map((part) => part.text);

const blockListOf = (request: Request): ContentBlock[] =>
	request.messageList.flatMap((message) =>
		typeof message.content === "string" ? [] : message.content,
	);

const textOfContent = (content: unknown): string =>
	Array.isArray(content)
		? content.map((block) => String(block?.text ?? "")).join("")
		: String(content ?? "");

export const toolResultTextOf = (sandbox: Sandbox, command: string): string => {
	const blockList = requestListOf(sandbox).flatMap(blockListOf);
	const call = blockList.find(
		(block) => block.type === "tool_use" && block.input?.command === command,
	);
	const result = blockList.find(
		(block) =>
			block.type === "tool_result" &&
			call !== undefined &&
			block.tool_use_id === call.id,
	);
	return textOfContent(result?.content);
};

export const stateSendBackListOf = (
	sandbox: Sandbox,
	taskId: string,
): string[] => {
	const heading = `# Task: Task ${taskId.slice(-2)}`;
	const last = requestListOf(sandbox)
		.filter((request) => userTextListOf(request)[0]?.includes(heading))
		.at(-1);
	return userTextListOf(last).filter((text) => text.startsWith(stateSendBack));
};

export const sessionFileListIn = (setup: ClientSetup): string[] =>
	fileListOf(join(setup.client, "execution")).filter(
		(name) => name.includes("/session/") && name.endsWith(".jsonl"),
	);

export const outputEvidenceListOf = (root: string): string[] =>
	recordListOf(root, "evidence").filter((record) =>
		record.includes("name: Agent output"),
	);

export const snapshotOf = (root: string): string[] =>
	fileListOf(root).map((name) => {
		const path = join(root, name);
		return `${name}\n${readFileSync(path, "utf8")}`;
	});
