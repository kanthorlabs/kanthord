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
import { delimiter, dirname, join, resolve } from "node:path";
import { before, describe, test } from "node:test";
import {
	type AgentProcess,
	buildImage,
	endOf,
	holdWhileCommandOf,
	type Run,
	startClient,
	waitForFile,
} from "./support/agent.ts";
import {
	bashStepOf,
	type ClientSetup,
	commitStep,
	doneStep,
	editUnderLock,
	errorOf,
	fileListOf,
	gitIdentity,
	helloStep,
	keyVariable,
	lineListOf,
	outcomeListOf,
	outputPath,
	recordListOf,
	runtimeOf,
	runtimePathOf,
	setupOf,
	validate,
} from "./support/client.ts";
import {
	containerListOn,
	keepFailedSandbox,
	type Sandbox,
	type Step,
	sandboxOf,
} from "./support/sandbox.ts";
import { githubToken } from "./support/secret-case.ts";
import { completeLineListOf, requestListOf } from "./support/transcript.ts";

interface PrTask {
	id: string;
	binding?: string;
	verification?: string[];
	annotation?: Record<string, string>;
	github?: boolean;
	position?: string;
}

interface PrSetup extends ClientSetup {
	gh: GhPlace;
}

interface GhPlace {
	bin: string;
	log: string;
	pr: string;
	body: string;
}

interface PrConfigParams {
	branch?: string;
	host?: Record<string, unknown>;
}

interface ShowParams {
	format: string;
	commit: string;
}

interface OutputParams {
	summary: string;
	decision: string;
}

const clientRunLimit = 1;
const firstTaskId = "task_01M97XEYRA9D1B7D0JV2Y94561";
const secondTaskId = "task_01M97XEYRA9D1B7D0JV2Y94562";
const thirdTaskId = "task_01M97XEYRA9D1B7D0JV2Y94563";
const fourthTaskId = "task_01M97XEYRA9D1B7D0JV2Y94564";
const githubRepository = "git@github.com:example/repo.git";
const ghRepository = "github.com/example/repo";
const issuePattern = "{annotation.type}/#{annotation.issue}-{annotation.alias}";
const helloAnnotation = { type: "feat", issue: "7", alias: "add-hello" };
const helloBranch = "feat/#7-add-hello";
const helloCommand = "test -f hello.txt";
const oneWayDecision = "The file name hello.txt is a contract.";
const twoWayDecision = "The file is at the top of the repository.";
const fakeGh = resolve(import.meta.dirname, "fake", "gh.ts");
const statusByName = { blocked: -1, available: 1, completed: 3 };
const gitOptionList = [
	"-c",
	"user.name=Person",
	"-c",
	"user.email=person@example.com",
];

const outputOf = (params: OutputParams): string =>
	[
		"---",
		"version: 1",
		"---",
		"",
		"## Summary",
		"",
		params.summary,
		"",
		"## Decision",
		"",
		params.decision,
		"",
		"## Remaining",
		"",
		"## Blocker",
		"",
		"## Suggestion",
		"",
		"Keep the file.",
		"",
	].join("\n");

const helloOutput = outputOf({
	summary: "Wrote hello.txt.",
	decision: `- two-way: ${twoWayDecision}\n- one-way: ${oneWayDecision}`,
});

const outputStepOf = (content: string): Step => ({
	tool: "write",
	input: { path: outputPath, content },
});

const workStepList: Step[] = [
	helloStep,
	commitStep,
	outputStepOf(helloOutput),
	doneStep,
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

const refOf = (remote: string, branch: string): string => {
	try {
		return git([
			"-C",
			remote,
			"rev-parse",
			"--verify",
			"--quiet",
			`refs/heads/${branch}`,
		]).trim();
	} catch {
		return "";
	}
};

const copyOf = (setup: ClientSetup): string => {
	const [copy, ...otherCopy] = readdirSync(join(setup.client, "repository"));
	assert.deepEqual(otherCopy, []);
	return join(setup.client, "repository", copy ?? "");
};

const hasObject = (copy: string, object: string): boolean => {
	try {
		git(["-C", copy, "cat-file", "-e", object]);
		return true;
	} catch {
		return false;
	}
};

const kanthordRefListOf = (copy: string): string[] =>
	lineListOf(
		git(["-C", copy, "for-each-ref", "--format=%(refname)", "refs/kanthord"]),
	);

const branchListOf = (remote: string): string[] =>
	lineListOf(
		git([
			"-C",
			remote,
			"for-each-ref",
			"--format=%(refname:strip=2)",
			"refs/heads",
		]),
	);

const showOf = (remote: string, params: ShowParams): string =>
	git([
		"-C",
		remote,
		"show",
		"--no-patch",
		`--format=${params.format}`,
		params.commit,
	]).trim();

const ghPlaceOf = (sandbox: Sandbox): GhPlace => {
	const directory = join(sandbox.directory, "gh");
	const bin = join(directory, "bin");
	mkdirSync(bin, { recursive: true });
	writeFileSync(
		join(bin, "gh"),
		`#!/bin/sh\nexec "${process.execPath}" "${fakeGh}" "$@"\n`,
	);
	chmodSync(join(bin, "gh"), 0o755);
	return {
		bin,
		log: join(directory, "gh.log"),
		pr: join(directory, "pr.json"),
		body: join(directory, "body.md"),
	};
};

const configOf = (
	sandbox: Sandbox,
	setup: ClientSetup,
	params: PrConfigParams,
): string =>
	JSON.stringify(
		{
			version: 1,
			directory: "client",
			mission: { kind: "file", root: "root" },
			llm: {
				model: "anthropic/claude-sonnet-4-6",
				thinking: "off",
				variables: [keyVariable],
				base_url: `http://${sandbox.fake}:8080`,
			},
			platform: { container: { network: sandbox.network } },
			git: {
				...gitIdentity,
				...(params.host === undefined ? {} : { host: params.host }),
			},
			...(params.branch === undefined
				? {}
				: {
						repository: {
							[`file://${setup.remote}`]: { branch: params.branch },
						},
					}),
			worker: [{ kind: "coder", selector: { worker: "coder" } }],
		},
		null,
		"\t",
	);

const prSetupOf = (sandbox: Sandbox, params: PrConfigParams = {}): PrSetup => {
	const setup = setupOf(sandbox);
	writeFileSync(setup.config, configOf(sandbox, setup, params));
	return { ...setup, gh: ghPlaceOf(sandbox) };
};

const yamlOf = (text: string): string => JSON.stringify(text);

const verificationLineListOf = (commandList: string[]): string[] =>
	commandList.length === 0
		? ["verification: []"]
		: [
				"verification:",
				...commandList.map((command) => `  - ${yamlOf(command)}`),
			];

const taskRecordOf = (setup: ClientSetup, task: PrTask): string =>
	[
		"---",
		"version: 1",
		`id: ${task.id}`,
		`name: Add hello ${task.id.slice(-2)}`,
		"label:",
		"  worker: coder",
		...(task.annotation === undefined
			? []
			: [
					"annotation:",
					...Object.entries(task.annotation).map(
						([key, value]) => `  ${key}: ${yamlOf(value)}`,
					),
				]),
		"bindings:",
		`  repository: ${yamlOf(task.binding ?? `file://${setup.remote}#main`)}`,
		...(task.github === false
			? []
			: [
					"externals:",
					`  github.repository: ${yamlOf(`${githubRepository}#${task.position ?? "main"}`)}`,
				]),
		...verificationLineListOf(task.verification ?? [helloCommand]),
		"---",
		"",
		"## Requirement",
		"",
		"Write the file hello.txt at the top of the repository.",
		"",
		"## Criterion",
		"",
		"The file exists.",
		"",
	].join("\n");

const writePrTask = (setup: ClientSetup, task: PrTask): void => {
	const directory = join(setup.root, "task", task.id);
	mkdirSync(directory, { recursive: true });
	writeFileSync(join(directory, "record.md"), taskRecordOf(setup, task));
	writeFileSync(
		join(directory, "runtime.json"),
		`${JSON.stringify({ version: 1, status: statusByName.available, message: [] })}\n`,
	);
};

const startPr = (setup: PrSetup, refused = ""): AgentProcess =>
	startClient(["run", "--config", setup.config], {
		env: {
			PATH: `${setup.gh.bin}${delimiter}${process.env.PATH}`,
			FAKE_GH_LOG: setup.gh.log,
			FAKE_GH_PR: setup.gh.pr,
			FAKE_GH_BODY: setup.gh.body,
			FAKE_GH_REFUSED: refused,
		},
	});

const runPr = (setup: PrSetup, refused = ""): Promise<Run> =>
	startPr(setup, refused).result;

const ghCallListOf = (setup: PrSetup): string[][] =>
	existsSync(setup.gh.log)
		? completeLineListOf(readFileSync(setup.gh.log, "utf8")).map((line) =>
				JSON.parse(line),
			)
		: [];

const ghOptionOf = (call: string[] | undefined, option: string): string =>
	call?.[call.indexOf(option) + 1] ?? "";

const executionOf = (setup: ClientSetup, taskId: string): string =>
	recordListOf(setup.root, "execution")
		.filter((record) => record.includes(`task_id: ${taskId}`))
		.at(-1) ?? "";

const prEvidenceListOf = (setup: ClientSetup): string[] =>
	recordListOf(setup.root, "evidence").filter((record) =>
		record.includes("name: Pull request"),
	);

const lineOf = (result: Run, taskId: string): Record<string, string> =>
	outcomeListOf(result).find((line) => line.task_id === taskId) ?? {};

const snapshotOf = (root: string): string[] =>
	fileListOf(root).map(
		(name) => `${name}\n${readFileSync(join(root, name), "utf8")}`,
	);

const requireValid = async (root: string): Promise<void> => {
	const result = await validate(root);
	assert.equal(result.status, 0, result.stderr);
};

const nodeWriteStepOf = (file: string, expression: string): Step =>
	bashStepOf(
		`node -e 'require("fs").writeFileSync(process.argv[1], ${expression})' ${file} ${githubToken}`,
	);

const secretStepListOf = (write: Step): Step[] => [
	write,
	commitStep,
	outputStepOf(helloOutput),
	doneStep,
];

describe("client run: branch and pull request", {
	concurrency: clientRunLimit,
}, () => {
	before(buildImage);
	keepFailedSandbox();

	test("happy case: pushes the commit of the agent to the branch of the pattern and makes the pr with the short body", async () => {
		await using sandbox = await sandboxOf(workStepList);
		const setup = prSetupOf(sandbox, { branch: issuePattern });
		writePrTask(setup, { id: firstTaskId, annotation: helloAnnotation });
		const result = await runPr(setup);
		assert.equal(result.status, 0, result.stderr);
		assert.equal(result.stderr, "");
		const line = lineOf(result, firstTaskId);
		assert.equal(line.outcome, "completed");
		assert.equal(line.pr, "https://github.com/example/repo/pull/1");
		const pushed = refOf(setup.remote, helloBranch);
		assert.notEqual(pushed, "");
		assert.equal(
			showOf(setup.remote, { format: "%P", commit: pushed }),
			refOf(setup.remote, "main"),
		);
		assert.equal(
			git(["-C", setup.remote, "show", `${pushed}:hello.txt`]),
			"hello\n",
		);
		assert.equal(
			showOf(setup.remote, { format: "%an <%ae> %cn <%ce>", commit: pushed }),
			`${gitIdentity.name} <${gitIdentity.email}> ${gitIdentity.name} <${gitIdentity.email}>`,
		);
		const callList = ghCallListOf(setup);
		assert.deepEqual(
			callList.map((call) => call.slice(0, 2).join(" ")),
			["pr list", "pr create"],
		);
		for (const call of callList) {
			assert.equal(ghOptionOf(call, "--repo"), ghRepository);
			assert.equal(ghOptionOf(call, "--head"), helloBranch);
		}
		assert.equal(ghOptionOf(callList[1], "--base"), "main");
		assert.equal(ghOptionOf(callList[1], "--title"), "Add hello 61");
		const execution = executionOf(setup, firstTaskId);
		const executionId = execution
			.split("\n")
			.find((item) => item.startsWith("id: "))
			?.slice(4);
		assert.equal(
			readFileSync(setup.gh.body, "utf8"),
			[
				"## Summary",
				"",
				"Wrote hello.txt.",
				"",
				"## Decisions",
				"",
				`- one-way: ${oneWayDecision}`,
				`- two-way: ${twoWayDecision}`,
				"",
				"## Testing",
				"",
				`- ${helloCommand}: passed`,
				"",
				`KanthorD task ${firstTaskId}, execution ${executionId}.`,
				"",
			].join("\n"),
		);
		const [evidence, ...rest] = prEvidenceListOf(setup);
		assert.deepEqual(rest, []);
		assert.match(
			evidence ?? "",
			/^link: https:\/\/github\.com\/example\/repo\/pull\/1$/m,
		);
		assert.equal(runtimeOf(setup.root, firstTaskId).status, 3);
		await requireValid(setup.root);
		assert.deepEqual(await containerListOn(sandbox), []);
	});

	test("edge case: a verification that fails and an agent that commits nothing publish nothing, and a task with no github.repository is pushed to the default branch with no pr", async () => {
		await using sandbox = await sandboxOf([
			...workStepList,
			outputStepOf(helloOutput),
			doneStep,
			...workStepList,
		]);
		const setup = prSetupOf(sandbox);
		writePrTask(setup, {
			id: firstTaskId,
			verification: ["test -f missing.txt"],
		});
		writePrTask(setup, { id: secondTaskId, verification: [] });
		writePrTask(setup, { id: thirdTaskId, github: false });
		const result = await runPr(setup);
		assert.equal(result.status, 0, result.stderr);
		assert.deepEqual(
			outcomeListOf(result).map((line) => [
				line.task_id,
				line.outcome,
				line.pr,
			]),
			[
				[firstTaskId, "blocked", undefined],
				[secondTaskId, "completed", undefined],
				[thirdTaskId, "completed", undefined],
			],
		);
		assert.deepEqual(branchListOf(setup.remote), [
			`kanthord/${thirdTaskId}`,
			"main",
		]);
		assert.equal(
			showOf(setup.remote, {
				format: "%P",
				commit: `kanthord/${thirdTaskId}`,
			}),
			refOf(setup.remote, "main"),
		);
		assert.deepEqual(ghCallListOf(setup), []);
		assert.deepEqual(prEvidenceListOf(setup), []);
		await requireValid(setup.root);
	});

	test("edge case: a commit that the verification makes, and a verification that resets HEAD, are not pushed", async () => {
		await using sandbox = await sandboxOf([...workStepList, ...workStepList]);
		const setup = prSetupOf(sandbox);
		writePrTask(setup, {
			id: firstTaskId,
			github: false,
			verification: [
				"git -c user.name=V -c user.email=v@example.com commit --quiet --allow-empty --message verify",
			],
		});
		writePrTask(setup, {
			id: secondTaskId,
			github: false,
			verification: ["git reset --quiet --hard HEAD~1"],
		});
		const result = await runPr(setup);
		assert.equal(result.status, 0, result.stderr);
		for (const taskId of [firstTaskId, secondTaskId]) {
			assert.equal(
				lineOf(result, taskId).outcome,
				"completed",
				`${taskId} ${errorOf(executionOf(setup, taskId))} ${JSON.stringify(recordListOf(setup.root, "evidence"))}`,
			);
			const pushed = `kanthord/${taskId}`;
			assert.equal(
				showOf(setup.remote, { format: "%s", commit: pushed }),
				"work",
				taskId,
			);
			assert.equal(
				showOf(setup.remote, { format: "%P", commit: pushed }),
				refOf(setup.remote, "main"),
			);
		}
	});

	test("edge case: a secret in a file, in UTF-16, in a binary file or in a path of the pushed commit refuses the push, and no value reaches the root or the repository copy", async () => {
		const caseList = [
			{
				id: firstTaskId,
				path: "key.txt",
				step: {
					tool: "write",
					input: { path: "/work/key.txt", content: `${githubToken}\n` },
				},
			},
			{
				id: secondTaskId,
				path: "utf16.txt",
				step: nodeWriteStepOf(
					"utf16.txt",
					'Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from("key: " + process.argv[2], "utf16le")])',
				),
			},
			{
				id: thirdTaskId,
				path: "key.bin",
				step: nodeWriteStepOf(
					"key.bin",
					"Buffer.concat([Buffer.from([0, 1, 2, 0]), Buffer.from(process.argv[2]), Buffer.from([0])])",
				),
			},
			{
				id: fourthTaskId,
				path: "redacted.secret.github_token",
				step: bashStepOf(`touch ${githubToken}.txt`),
			},
		];
		await using sandbox = await sandboxOf(
			caseList.flatMap((item) => secretStepListOf(item.step)),
		);
		const setup = prSetupOf(sandbox);
		for (const item of caseList) {
			writePrTask(setup, { id: item.id, verification: [] });
		}
		const result = await runPr(setup);
		assert.equal(result.status, 0, result.stderr);
		const copy = copyOf(setup);
		for (const item of caseList) {
			assert.equal(lineOf(result, item.id).outcome, "blocked", item.path);
			const [code, detail] = errorOf(executionOf(setup, item.id)).split("\n");
			assert.equal(code, "error.repository.secret.found", item.path);
			const parsed = JSON.parse(detail ?? "{}");
			assert.match(parsed.object ?? "", /^[0-9a-f]{40}$/, item.path);
			assert.equal(parsed.path, item.path);
			assert.equal(parsed.kind, "github_token", item.path);
			assert.equal(hasObject(copy, parsed.object), false, item.path);
		}
		assert.deepEqual(kanthordRefListOf(copy), []);
		assert.ok(
			!git(["-C", copy, "cat-file", "--batch-all-objects", "--batch"]).includes(
				githubToken,
			),
		);
		assert.deepEqual(branchListOf(setup.remote), ["main"]);
		assert.deepEqual(ghCallListOf(setup), []);
		for (const text of snapshotOf(setup.root)) {
			assert.ok(!text.includes(githubToken), text.split("\n")[0]);
		}
		await requireValid(setup.root);
	});

	test("edge case: a commit in another identity, and a tree with an entry that Git reads as .git, are refused before the push and leave nothing in the repository copy", async () => {
		const dotGit = "$(printf '.g\\342\\200\\214it')";
		await using sandbox = await sandboxOf([
			helloStep,
			bashStepOf(
				"git add -A && git -c user.name=Other -c user.email=other@example.com commit --quiet --message work",
			),
			outputStepOf(helloOutput),
			doneStep,
			bashStepOf(
				`blob=$(echo x | git hash-object -w --stdin) && tree=$(printf '100644 blob %s\\t%s\\n' "$blob" "${dotGit}" | git mktree) && commit=$(git commit-tree -m work -p HEAD "$tree") && git reset --quiet --hard "$commit"`,
			),
			outputStepOf(helloOutput),
			doneStep,
		]);
		const setup = prSetupOf(sandbox);
		writePrTask(setup, { id: firstTaskId, verification: [] });
		writePrTask(setup, { id: secondTaskId, verification: [] });
		const result = await runPr(setup);
		assert.equal(result.status, 0, result.stderr);
		const [authorCode, authorDetail] = errorOf(
			executionOf(setup, firstTaskId),
		).split("\n");
		assert.equal(authorCode, "error.repository.author.unexpected");
		assert.match(authorDetail ?? "", /^\{"commit":"[0-9a-f]{40}"\}$/);
		const copy = copyOf(setup);
		const refused = JSON.parse(authorDetail ?? "{}");
		assert.equal(hasObject(copy, refused.commit), false);
		assert.deepEqual(kanthordRefListOf(copy), []);
		assert.equal(
			errorOf(executionOf(setup, secondTaskId)).split("\n")[0],
			"error.repository.bundle.invalid",
		);
		assert.deepEqual(
			outcomeListOf(result).map((line) => line.outcome),
			["blocked", "blocked"],
		);
		assert.deepEqual(branchListOf(setup.remote), ["main"]);
		assert.deepEqual(ghCallListOf(setup), []);
	});

	test("edge case: a second execution of the same task replaces its branch and updates the open pr, and a second task whose branch is the same is refused", async () => {
		await using sandbox = await sandboxOf([
			...workStepList,
			{
				tool: "write",
				input: { path: "/work/hello.txt", content: "other\n" },
			},
			commitStep,
			outputStepOf(helloOutput),
			doneStep,
			...workStepList,
		]);
		const setup = prSetupOf(sandbox, { branch: issuePattern });
		writePrTask(setup, { id: firstTaskId, annotation: helloAnnotation });
		const first = await runPr(setup, "pr create");
		assert.equal(first.status, 0, first.stderr);
		assert.equal(lineOf(first, firstTaskId).outcome, "blocked");
		assert.equal(
			errorOf(executionOf(setup, firstTaskId)),
			`error.git_host.pr.failed\n${JSON.stringify({ reason: "gh: pr create is refused" })}`,
		);
		const firstCommit = refOf(setup.remote, helloBranch);
		assert.notEqual(firstCommit, "");
		const link = "https://github.com/example/repo/pull/9";
		writeFileSync(
			setup.gh.pr,
			JSON.stringify([{ repository: ghRepository, head: helloBranch, link }]),
		);
		await editUnderLock(setup.root, [
			{
				path: runtimePathOf(setup.root, firstTaskId),
				edit: () =>
					`${JSON.stringify({ version: 1, status: statusByName.available, message: [] })}\n`,
			},
		]);
		writePrTask(setup, { id: secondTaskId, annotation: helloAnnotation });
		writeFileSync(setup.gh.log, "");
		const second = await runPr(setup);
		assert.equal(second.status, 0, second.stderr);
		assert.equal(
			lineOf(second, firstTaskId).outcome,
			"completed",
			errorOf(executionOf(setup, firstTaskId)),
		);
		assert.equal(lineOf(second, firstTaskId).pr, link);
		const secondCommit = refOf(setup.remote, helloBranch);
		assert.notEqual(secondCommit, firstCommit);
		assert.equal(
			git(["-C", setup.remote, "show", `${secondCommit}:hello.txt`]),
			"other\n",
		);
		assert.deepEqual(
			ghCallListOf(setup).map((call) => call.slice(0, 2).join(" ")),
			["pr list", "pr edit"],
		);
		assert.equal(ghCallListOf(setup)[1]?.[2], link);
		assert.equal(lineOf(second, secondTaskId).outcome, "blocked");
		assert.equal(
			errorOf(executionOf(setup, secondTaskId)).split("\n")[0],
			"error.repository.push.failed",
		);
		assert.equal(refOf(setup.remote, helloBranch), secondCommit);
		await requireValid(setup.root);
	});

	test("edge case: a push that the remote refuses, and a branch that a person pushed, end the execution blocked", async () => {
		await using sandbox = await sandboxOf([...workStepList, ...workStepList]);
		const setup = prSetupOf(sandbox);
		const hooked = join(sandbox.directory, "setup", "hooked.git");
		git(["clone", "--quiet", "--bare", setup.remote, hooked]);
		writeFileSync(
			join(hooked, "hooks", "pre-receive"),
			"#!/bin/sh\necho refused by the remote >&2\nexit 1\n",
		);
		chmodSync(join(hooked, "hooks", "pre-receive"), 0o755);
		const person = git([
			"-C",
			setup.remote,
			"commit-tree",
			"-m",
			"person",
			"-p",
			"main",
			"main^{tree}",
		]).trim();
		git([
			"-C",
			setup.remote,
			"update-ref",
			`refs/heads/kanthord/${firstTaskId}`,
			person,
		]);
		writePrTask(setup, { id: firstTaskId });
		writePrTask(setup, {
			id: secondTaskId,
			binding: `file://${hooked}#main`,
		});
		const result = await runPr(setup);
		assert.equal(result.status, 0, result.stderr);
		for (const taskId of [firstTaskId, secondTaskId]) {
			assert.equal(lineOf(result, taskId).outcome, "blocked", taskId);
			assert.equal(
				errorOf(executionOf(setup, taskId)).split("\n")[0],
				"error.repository.push.failed",
				taskId,
			);
		}
		assert.equal(refOf(setup.remote, `kanthord/${firstTaskId}`), person);
		assert.deepEqual(branchListOf(hooked), ["main"]);
		assert.deepEqual(ghCallListOf(setup), []);
	});

	test("edge case: a stop that kills the push after the remote took the branch leaves a lease that the next execution of the task holds", async () => {
		await using sandbox = await sandboxOf([
			...workStepList,
			{
				tool: "write",
				input: { path: "/work/hello.txt", content: "other\n" },
			},
			commitStep,
			outputStepOf(helloOutput),
			doneStep,
		]);
		const setup = prSetupOf(sandbox);
		writePrTask(setup, { id: firstTaskId, github: false });
		const marker = join(sandbox.directory, "post-receive");
		const hook = join(setup.remote, "hooks", "post-receive");
		mkdirSync(dirname(hook), { recursive: true });
		writeFileSync(
			hook,
			`#!/bin/sh\n[ -e "${marker}" ] && exit 0\n: > "${marker}"\n${holdWhileCommandOf(marker)}\n`,
		);
		chmodSync(hook, 0o755);
		const client = startPr(setup);
		await waitForFile(marker, { source: client });
		client.child.kill("SIGTERM");
		const stopped = await endOf(client);
		assert.equal(stopped.status, 0, stopped.stderr);
		assert.equal(
			runtimeOf(setup.root, firstTaskId).status,
			statusByName.blocked,
		);
		const branch = `kanthord/${firstTaskId}`;
		const firstCommit = refOf(setup.remote, branch);
		assert.notEqual(firstCommit, "");
		await editUnderLock(setup.root, [
			{
				path: runtimePathOf(setup.root, firstTaskId),
				edit: () =>
					`${JSON.stringify({ version: 1, status: statusByName.available, message: [] })}\n`,
			},
		]);
		const second = await runPr(setup);
		assert.equal(second.status, 0, second.stderr);
		assert.equal(
			lineOf(second, firstTaskId).outcome,
			"completed",
			errorOf(executionOf(setup, firstTaskId)),
		);
		const secondCommit = refOf(setup.remote, branch);
		assert.notEqual(secondCommit, firstCommit);
		assert.equal(
			git(["-C", setup.remote, "show", `${secondCommit}:hello.txt`]),
			"other\n",
		);
		await requireValid(setup.root);
	});

	test("edge case: a pattern that the task cannot fill is refused before the agent starts, and a pattern that client.json cannot hold is refused", async () => {
		await using sandbox = await sandboxOf([]);
		const setup = prSetupOf(sandbox, { branch: issuePattern });
		writePrTask(setup, {
			id: firstTaskId,
			annotation: { type: "feat", issue: "7" },
		});
		writePrTask(setup, {
			id: secondTaskId,
			annotation: { ...helloAnnotation, alias: "add..hello" },
		});
		writePrTask(setup, {
			id: thirdTaskId,
			annotation: { ...helloAnnotation, type: "@{-1}" },
		});
		const outer = dirname(setup.config);
		git(["-C", outer, "init", "--quiet", "--initial-branch", "main"]);
		git(["-C", outer, "commit", "--quiet", "--allow-empty", "-m", "a"]);
		git(["-C", outer, "checkout", "--quiet", "-b", "previous"]);
		git(["-C", outer, "checkout", "--quiet", "main"]);
		const result = await runPr(setup);
		assert.equal(result.status, 0, result.stderr);
		assert.equal(
			errorOf(executionOf(setup, firstTaskId)),
			`error.repository.branch.annotation_missing\n${JSON.stringify({ key: "alias" })}`,
		);
		assert.equal(
			errorOf(executionOf(setup, secondTaskId)),
			`error.repository.branch.malformed\n${JSON.stringify({ branch: "feat/#7-add..hello" })}`,
		);
		assert.equal(
			errorOf(executionOf(setup, thirdTaskId)),
			`error.repository.branch.malformed\n${JSON.stringify({ branch: "@{-1}/#7-add-hello" })}`,
		);
		assert.deepEqual(requestListOf(sandbox), []);
		assert.deepEqual(await containerListOn(sandbox), []);
		const address = `file://${setup.remote}`;
		for (const branch of [
			"{task}",
			"kanthord/{task_id",
			"kanthord/}",
			"{annotation.}",
			"",
		]) {
			writeFileSync(setup.config, configOf(sandbox, setup, { branch }));
			const refused = await runPr(setup);
			assert.equal(refused.status, 1, branch);
			assert.deepEqual(
				lineListOf(refused.stderr),
				[
					`${setup.config}: error.client.config.invalid ${JSON.stringify({ path: ["repository", address, "branch"] })}`,
				],
				branch,
			);
		}
		writeFileSync(
			setup.config,
			configOf(sandbox, setup, { host: { github: { kind: "api" } } }),
		);
		const host = await runPr(setup);
		assert.equal(host.status, 1);
		assert.deepEqual(lineListOf(host.stderr), [
			`${setup.config}: error.client.config.invalid ${JSON.stringify({ path: ["git", "host", "github", "kind"] })}`,
		]);
	});

	test("edge case: a body escapes raw HTML, cuts a long summary and keeps every decision whole on one line", async () => {
		const longSummary = `<details>\n\n${"word ".repeat(11_900)}${`${githubToken} `.repeat(400)}`;
		await using sandbox = await sandboxOf([
			helloStep,
			commitStep,
			outputStepOf(
				outputOf({
					summary: longSummary,
					decision: `- one-way: ${oneWayDecision}\n  It spans <two> lines.\n- two-way: ${twoWayDecision}`,
				}),
			),
			doneStep,
		]);
		const setup = prSetupOf(sandbox, {
			host: { github: { kind: "gh" } },
		});
		writePrTask(setup, { id: firstTaskId });
		const result = await runPr(setup);
		assert.equal(result.status, 0, result.stderr);
		assert.equal(lineOf(result, firstTaskId).outcome, "completed");
		const body = readFileSync(setup.gh.body, "utf8");
		assert.ok(body.length <= 60_000, String(body.length));
		assert.ok(body.startsWith("## Summary\n\n&lt;details&gt;\n"));
		assert.ok(!body.includes("<details>"));
		assert.ok(!body.includes(githubToken.slice(0, 4)));
		assert.ok(body.includes('evidence "Agent output"'));
		assert.ok(
			body.includes(
				`\n- one-way: ${oneWayDecision}\\u000a  It spans &lt;two&gt; lines.\n- two-way: ${twoWayDecision}\n`,
			),
		);
		assert.ok(body.endsWith(".\n"));
	});

	test("edge case: a position that is a commit or a tag makes the pr against the default branch", async () => {
		await using sandbox = await sandboxOf([...workStepList, ...workStepList]);
		const setup = prSetupOf(sandbox);
		const main = refOf(setup.remote, "main");
		git(["-C", setup.remote, "tag", "v1", main]);
		writePrTask(setup, { id: firstTaskId, position: main });
		writePrTask(setup, { id: secondTaskId, position: "v1" });
		const result = await runPr(setup);
		assert.equal(result.status, 0, result.stderr);
		const createList = ghCallListOf(setup).filter(
			(call) => call[1] === "create",
		);
		assert.deepEqual(
			createList.map((call) => [
				ghOptionOf(call, "--head"),
				ghOptionOf(call, "--base"),
			]),
			[
				[`kanthord/${firstTaskId}`, "main"],
				[`kanthord/${secondTaskId}`, "main"],
			],
		);
		assert.deepEqual(
			outcomeListOf(result).map((line) => line.outcome),
			["completed", "completed"],
		);
	});
});
