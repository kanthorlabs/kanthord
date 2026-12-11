import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
	existsSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	utimesSync,
	writeFileSync,
} from "node:fs";
import { join, relative } from "node:path";
import { before, describe, test } from "node:test";
import {
	buildImage,
	containerListOn,
	partListOf,
	type Run,
	requestListOf,
	runClient,
	runContract,
	type Sandbox,
	type Step,
	startClient,
	withSandbox,
} from "./support/agent.ts";
import { githubToken, stripeValue } from "./support/secret-case.ts";

interface TaskDraft {
	id: string;
	binding: string;
	verification: string[];
}

interface ClientSetup {
	root: string;
	client: string;
	config: string;
	remote: string;
}

interface ConfigParams {
	network?: string;
	override?: Record<string, unknown>;
}

interface OutputText {
	summary: string;
	remaining: string;
	blocker: string;
}

const clientRunLimit = 1;
const firstTaskId = "task_01M97XEYRA9D1B7D0JV2Y94541";
const secondTaskId = "task_01M97XEYRA9D1B7D0JV2Y94542";
const thirdTaskId = "task_01M97XEYRA9D1B7D0JV2Y94543";
const requirement = "Write the file hello.txt at the top of the repository.";
const criterion = "The file exists and the agent ran in the container.";
const helloCommand = "test -f hello.txt";
const markerCommand = "test -f /tmp/agent-marker";
const outputPath = "/output/output.md";
const workerIdLine = /^worker_id: worker_[0-9A-HJKMNP-TV-Z]{26}$/m;
const keyVariable = "ANTHROPIC_API_KEY";
const gitIdentity = { name: "KanthorD", email: "kanthord@example.com" };
const gitOptionList = [
	"-c",
	"user.name=kanthord",
	"-c",
	"user.email=kanthord@example.invalid",
	"-c",
	"init.defaultBranch=main",
];

const outputOf = (text: OutputText): string =>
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

const finishedOutput = outputOf({
	summary: "Wrote hello.txt.",
	remaining: "",
	blocker: "",
});

const workStepList: Step[] = [
	{ tool: "write", input: { path: "/work/hello.txt", content: "hello\n" } },
	{ tool: "bash", input: { command: "touch /tmp/agent-marker" } },
	{ tool: "write", input: { path: outputPath, content: finishedOutput } },
	{ text: "done" },
];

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

const writeTask = (root: string, draft: TaskDraft): void => {
	const directory = join(root, "task", draft.id);
	mkdirSync(directory, { recursive: true });
	writeFileSync(join(directory, "record.md"), taskRecordOf(draft));
	writeFileSync(
		join(directory, "runtime.json"),
		`${JSON.stringify({ version: 1, status: 1 })}\n`,
	);
};

const configOf = (sandbox: Sandbox, params: ConfigParams): string => {
	const config = {
		version: 1,
		directory: "client",
		mission: { kind: "file", root: "root" },
		llm: {
			model: "anthropic/claude-sonnet-4-6",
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

const setupOf = (sandbox: Sandbox, params: ConfigParams = {}): ClientSetup => {
	const base = join(sandbox.directory, "setup");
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

const fileBindingOf = (setup: ClientSetup): string =>
	`file://${setup.remote}#main`;

const run = (setup: ClientSetup): Promise<Run> =>
	runClient(["run", "--config", setup.config]);

const lineListOf = (text: string): string[] =>
	text.split("\n").filter((line) => line !== "");

const outcomeListOf = (result: Run): Record<string, string>[] =>
	lineListOf(result.stdout).map((line) => JSON.parse(line));

const fileListOf = (directory: string): string[] =>
	existsSync(directory)
		? readdirSync(directory, { recursive: true, withFileTypes: true })
				.filter((entry) => entry.isFile())
				.map((entry) => relative(directory, join(entry.parentPath, entry.name)))
				.sort()
		: [];

const recordListOf = (root: string, table: string): string[] =>
	(existsSync(join(root, table)) ? readdirSync(join(root, table)) : [])
		.filter((name) => name.startsWith(`${table}_`))
		.sort()
		.map((name) => readFileSync(join(root, table, name, "record.md"), "utf8"));

const statusOf = (root: string, taskId: string): number =>
	JSON.parse(readFileSync(join(root, "task", taskId, "runtime.json"), "utf8"))
		.status;

const errorOf = (record: string): string =>
	record.slice(record.indexOf("## Error") + "## Error".length).trim();

const verificationListOf = (root: string): string[] =>
	recordListOf(root, "evidence").filter((record) =>
		record.includes("\nverification:\n"),
	);

const validate = async (root: string): Promise<string> => {
	const result = await runContract(["validate", root]);
	assert.equal(result.status, 0, result.stderr);
	return result.stdout;
};

const snapshotOf = (root: string): string[] =>
	fileListOf(root).map((name) => {
		const path = join(root, name);
		return `${name}\n${readFileSync(path, "utf8")}`;
	});

describe("client run", { concurrency: clientRunLimit }, () => {
	before(buildImage);

	test("happy case: takes an available task, runs the agent and the verification in one container, and completes the task", async () => {
		await withSandbox(workStepList, async (sandbox) => {
			const setup = setupOf(sandbox);
			writeTask(setup.root, {
				id: firstTaskId,
				binding: fileBindingOf(setup),
				verification: [helloCommand, markerCommand],
			});
			const result = await run(setup);
			assert.equal(result.status, 0, result.stderr);
			assert.equal(result.stderr, "");
			const [line, ...rest] = outcomeListOf(result);
			assert.deepEqual(rest, []);
			assert.equal(line?.task_id, firstTaskId);
			assert.equal(line?.outcome, "completed");
			assert.match(line?.execution_id ?? "", /^execution_/);
			const validated = await validate(setup.root);
			assert.match(validated, new RegExp(`${firstTaskId}: completed`));
			assert.match(validated, /execution_\w+: completed/);
			const [execution, ...otherExecution] = recordListOf(
				setup.root,
				"execution",
			);
			assert.deepEqual(otherExecution, []);
			assert.match(execution ?? "", workerIdLine);
			assert.match(execution ?? "", /^platform: container$/m);
			assert.match(execution ?? "", /^ended_at: \d+$/m);
			assert.equal(errorOf(execution ?? ""), "");
			const verificationList = verificationListOf(setup.root);
			assert.equal(verificationList.length, 2);
			for (const command of [helloCommand, markerCommand]) {
				const evidence = verificationList.find((record) =>
					record.includes(`  command: ${command}\n`),
				);
				assert.ok(evidence, command);
				assert.match(evidence, new RegExp(`^name: ${command}$`, "m"));
				assert.match(evidence, /^ {2}exit_code: 0$/m);
			}
			const outputEvidence = recordListOf(setup.root, "evidence").find(
				(record) => record.includes("name: Agent output"),
			);
			assert.match(outputEvidence ?? "", /\/file\/output\.md$/m);
			const rootFileList = fileListOf(setup.root);
			assert.ok(
				rootFileList.some((name) => name.endsWith("/file/output.md")),
				rootFileList.join("\n"),
			);
			assert.ok(
				!rootFileList.some((name) => name.endsWith(".jsonl")),
				rootFileList.join("\n"),
			);
			const firstText = partListOf(requestListOf(sandbox)[0])
				.map((part) => part.text)
				.join("\n");
			for (const text of [
				requirement,
				criterion,
				helloCommand,
				markerCommand,
				outputPath,
			]) {
				assert.ok(firstText.includes(text), text);
			}
			const [copy, ...otherCopy] = readdirSync(
				join(setup.client, "repository"),
			);
			assert.deepEqual(otherCopy, []);
			assert.equal(
				git([
					"-C",
					join(setup.client, "repository", copy ?? ""),
					"config",
					"extensions.preciousObjects",
				]).trim(),
				"true",
			);
			assert.deepEqual(await containerListOn(sandbox), []);
		});
	});

	test("edge case: a command that fails makes the task blocked, and its output, with the standard error joined in order, is in the file that its evidence links", async () => {
		await withSandbox(workStepList, async (sandbox) => {
			const setup = setupOf(sandbox);
			writeTask(setup.root, {
				id: firstTaskId,
				binding: fileBindingOf(setup),
				verification: ["echo out && echo err >&2 && test -f missing.txt"],
			});
			const result = await run(setup);
			assert.equal(result.status, 0, result.stderr);
			assert.equal(outcomeListOf(result)[0]?.outcome, "blocked");
			assert.equal(statusOf(setup.root, firstTaskId), -1);
			const [evidence] = verificationListOf(setup.root);
			assert.match(evidence ?? "", /^ {2}exit_code: 1$/m);
			const output = fileListOf(setup.root).find((name) =>
				name.endsWith("/file/verification/1.txt"),
			);
			assert.ok(output);
			assert.match(evidence ?? "", /\/file\/verification\/1\.txt$/m);
			assert.equal(
				readFileSync(join(setup.root, output), "utf8"),
				"out\nerr\n",
			);
			await validate(setup.root);
		});
	});

	test("edge case: a repository binding whose protocol is not file is refused before the agent starts", async () => {
		await withSandbox([], async (sandbox) => {
			const setup = setupOf(sandbox);
			const bindingList = [
				{
					id: firstTaskId,
					binding: "git@github.com:kanthorlabs/example.git#main",
					protocol: "ssh",
				},
				{
					id: secondTaskId,
					binding: "https://github.com/kanthorlabs/example.git#main",
					protocol: "https",
				},
			];
			for (const item of bindingList) {
				writeTask(setup.root, { ...item, verification: [helloCommand] });
			}
			const result = await run(setup);
			assert.equal(result.status, 0, result.stderr);
			assert.deepEqual(
				outcomeListOf(result).map((line) => [line.task_id, line.outcome]),
				bindingList.map((item) => [item.id, "blocked"]),
			);
			const executionList = recordListOf(setup.root, "execution");
			for (const item of bindingList) {
				const execution = executionList.find((record) =>
					record.includes(`task_id: ${item.id}`),
				);
				assert.match(execution ?? "", /^platform: container$/m);
				assert.equal(
					errorOf(execution ?? ""),
					`error.repository.protocol.refused\n${JSON.stringify({ protocol: item.protocol })}`,
				);
			}
			assert.deepEqual(requestListOf(sandbox), []);
			assert.deepEqual(await containerListOn(sandbox), []);
			await validate(setup.root);
		});
	});

	test("edge case: two clients that start at the same moment never take the same task", async () => {
		await withSandbox(workStepList, async (sandbox) => {
			const setup = setupOf(sandbox);
			writeTask(setup.root, {
				id: firstTaskId,
				binding: fileBindingOf(setup),
				verification: [helloCommand],
			});
			const second = join(sandbox.directory, "setup", "second.json");
			writeFileSync(
				second,
				readFileSync(setup.config, "utf8").replace(
					'"directory": "client"',
					'"directory": "second"',
				),
			);
			const resultList = await Promise.all([
				startClient(["run", "--config", setup.config]).result,
				startClient(["run", "--config", second]).result,
			]);
			for (const result of resultList) {
				assert.equal(result.status, 0, result.stderr);
			}
			assert.deepEqual(
				resultList.map((result) => lineListOf(result.stdout).length).sort(),
				[0, 1],
			);
			assert.equal(recordListOf(setup.root, "execution").length, 1);
			assert.equal(statusOf(setup.root, firstTaskId), 3);
		});
	});

	test("edge case: a lock whose holder died, and the break of a breaker that died, are taken over", async () => {
		await withSandbox(workStepList, async (sandbox) => {
			const setup = setupOf(sandbox);
			writeTask(setup.root, {
				id: firstTaskId,
				binding: fileBindingOf(setup),
				verification: [helloCommand],
			});
			const lock = join(setup.root, "task", firstTaskId, ".lock");
			const breaker = join(setup.root, "task", firstTaskId, ".lock-break-dead");
			const deadAt = Date.now() - 60_000;
			mkdirSync(lock);
			writeFileSync(
				join(lock, "owner.json"),
				JSON.stringify({ token: "dead", pid: 999999, at: deadAt }),
			);
			mkdirSync(breaker);
			utimesSync(breaker, deadAt / 1000, deadAt / 1000);
			const result = await run(setup);
			assert.equal(result.status, 0, result.stderr);
			assert.equal(outcomeListOf(result)[0]?.outcome, "completed");
			assert.equal(statusOf(setup.root, firstTaskId), 3);
			assert.deepEqual(
				readdirSync(join(setup.root, "task", firstTaskId)).filter((name) =>
					name.startsWith("."),
				),
				[],
			);
		});
	});

	test("edge case: an output with a blocker, an output with remaining work and a missing output end the execution at once with no verification", async () => {
		const blockerOutput = outputOf({
			summary: "Read the repository.",
			remaining: "",
			blocker: "A ruling on the file name.",
		});
		const remainingOutput = outputOf({
			summary: "Started the file.",
			remaining: "- The content of the file.",
			blocker: "",
		});
		await withSandbox(
			[
				{ tool: "write", input: { path: outputPath, content: blockerOutput } },
				{ text: "done" },
				{
					tool: "write",
					input: { path: outputPath, content: remainingOutput },
				},
				{ text: "done" },
				{ text: "done" },
			],
			async (sandbox) => {
				const setup = setupOf(sandbox);
				for (const id of [firstTaskId, secondTaskId, thirdTaskId]) {
					writeTask(setup.root, {
						id,
						binding: fileBindingOf(setup),
						verification: [helloCommand],
					});
				}
				const result = await run(setup);
				assert.equal(result.status, 0, result.stderr);
				assert.deepEqual(
					outcomeListOf(result).map((line) => line.outcome),
					["blocked", "blocked", "blocked"],
				);
				const executionList = recordListOf(setup.root, "execution");
				assert.deepEqual(
					executionList.map((record) => errorOf(record).split("\n")[0]),
					[
						"error.output.verdict.blocker",
						"error.output.verdict.remaining",
						"error.output.verdict.incorrect",
					],
				);
				assert.match(
					errorOf(executionList[2] ?? ""),
					/^error\.output\.verdict\.incorrect\n\{"code":\["error\.output\.file\.missing"\]\}$/,
				);
				assert.deepEqual(verificationListOf(setup.root), []);
				assert.equal(
					recordListOf(setup.root, "evidence").filter((record) =>
						record.includes("name: Agent output"),
					).length,
					2,
				);
				await validate(setup.root);
			},
		);
	});

	test("edge case: a secret in the output file, or in a key of a JSON line that a command prints, never reaches the root", async () => {
		const secretOutput = outputOf({
			summary: `Added the key. STRIPE_SECRET: ${stripeValue}`,
			remaining: "",
			blocker: "",
		});
		await withSandbox(
			[
				{ tool: "write", input: { path: outputPath, content: secretOutput } },
				{
					tool: "write",
					input: {
						path: "/work/key.json",
						content: `${JSON.stringify({ [githubToken]: "the key" })}\n`,
					},
				},
				{ text: "done" },
			],
			async (sandbox) => {
				const setup = setupOf(sandbox);
				writeTask(setup.root, {
					id: firstTaskId,
					binding: fileBindingOf(setup),
					verification: ["cat key.json"],
				});
				const result = await run(setup);
				assert.equal(result.status, 0, result.stderr);
				const command = fileListOf(setup.root).find((name) =>
					name.endsWith("/file/verification/1.txt"),
				);
				assert.ok(command);
				assert.ok(
					readFileSync(join(setup.root, command), "utf8").includes(
						"redacted.secret.github_token",
					),
				);
				const output = fileListOf(setup.root).find((name) =>
					name.endsWith("/file/output.md"),
				);
				assert.ok(output);
				assert.ok(
					readFileSync(join(setup.root, output), "utf8").includes(
						"redacted.secret.env_file_secret",
					),
				);
				for (const text of snapshotOf(setup.root)) {
					assert.ok(!text.includes(stripeValue), text.split("\n")[0]);
					assert.ok(!text.includes(githubToken), text.split("\n")[0]);
				}
			},
		);
	});

	test("edge case: a worker that is not ready takes no task", async () => {
		await withSandbox([], async (sandbox) => {
			const network = `${sandbox.network}-missing`;
			const setup = setupOf(sandbox, { network });
			writeTask(setup.root, {
				id: firstTaskId,
				binding: fileBindingOf(setup),
				verification: [helloCommand],
			});
			const result = await run(setup);
			assert.equal(result.status, 1, result.stderr);
			assert.equal(result.stdout, "");
			assert.deepEqual(lineListOf(result.stderr), [
				`error.container.network.unknown ${JSON.stringify({ network })}`,
			]);
			assert.equal(statusOf(setup.root, firstTaskId), 1);
			assert.deepEqual(recordListOf(setup.root, "execution"), []);
		});
	});

	test("edge case: a client that cannot run exits with 1 and leaves the root unchanged", async () => {
		await withSandbox([], async (sandbox) => {
			const setup = setupOf(sandbox);
			writeTask(setup.root, {
				id: firstTaskId,
				binding: fileBindingOf(setup),
				verification: [helloCommand],
			});
			const before = snapshotOf(setup.root);
			const file = setup.config;
			const caseList = [
				{
					override: {},
					file: join(sandbox.directory, "missing.json"),
					line: `${join(sandbox.directory, "missing.json")}: error.client.config.missing {"reason":"ENOENT"}`,
				},
				{
					override: { extra: 1 },
					file,
					line: `${file}: error.client.config.invalid {"path":["extra"]}`,
				},
				{
					override: { llm: { model: "anthropic/claude-sonnet-4-6" } },
					file,
					line: `${file}: error.client.config.invalid {"path":["llm","variables"]}`,
				},
				{
					override: {
						worker: [
							{ kind: "coder", selector: JSON.parse('{"__proto__":"x"}') },
						],
					},
					file,
					line: `${file}: error.client.config.invalid {"path":["worker","0","selector","__proto__"]}`,
				},
				{
					override: { worker: [] },
					file,
					line: `${file}: error.client.worker.missing`,
				},
				{
					override: { platform: {} },
					file,
					line: `${file}: error.client.platform.missing`,
				},
				{
					override: { git: undefined },
					file,
					line: `${file}: error.client.config.invalid {"path":["git"]}`,
				},
				...["Kanthor<D", "KanthorD."].map((name) => ({
					override: { git: { ...gitIdentity, name } },
					file,
					line: `${file}: error.client.config.invalid {"path":["git","name"]}`,
				})),
				...[
					"kanthord",
					"kanthord @example.com",
					"kanthord@example.com.",
					"'kanthord@example.com",
				].map((email) => ({
					override: { git: { ...gitIdentity, email } },
					file,
					line: `${file}: error.client.config.invalid {"path":["git","email"]}`,
				})),
			];
			for (const item of caseList) {
				writeFileSync(
					setup.config,
					configOf(sandbox, { override: item.override }),
				);
				const result = await runClient(["run", "--config", item.file]);
				assert.equal(result.status, 1, item.line);
				assert.equal(result.stdout, "", item.line);
				assert.deepEqual(lineListOf(result.stderr), [item.line]);
				assert.deepEqual(snapshotOf(setup.root), before, item.line);
			}
			writeFileSync(setup.config, configOf(sandbox, {}));
			writeFileSync(join(setup.root, "task", "unknown"), "text");
			const broken = snapshotOf(setup.root);
			const result = await run(setup);
			assert.equal(result.status, 1);
			assert.equal(result.stdout, "");
			assert.deepEqual(lineListOf(result.stderr), [
				"task/unknown: error.directory.task.unknown_name",
			]);
			assert.deepEqual(snapshotOf(setup.root), broken);
		});
	});
});
