import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { delimiter, join } from "node:path";
import { before, describe, test } from "node:test";
import { buildImage, type Run, runClient } from "./support/agent.ts";
import {
	type ClientSetup,
	commitStep,
	doneStep,
	gitIdentity,
	helloStep,
	keyVariable,
	lineListOf,
	outcomeListOf,
	outputStep,
	recordListOf,
	runtimeOf,
	setupOf,
	validate,
	writeTask,
} from "./support/client.ts";
import { type FakePlace, fakePlaceOf } from "./support/host.ts";
import {
	keepFailedSandbox,
	type Sandbox,
	type Step,
	sandboxOf,
} from "./support/sandbox.ts";
import { requestListOf } from "./support/transcript.ts";

interface SshSetup extends ClientSetup {
	fake: FakePlace;
}

interface HostParams {
	variable?: string;
}

interface SshCall {
	argumentList: string[];
	name: string;
	path: string;
	agent: string | null;
}

const clientRunLimit = 1;
const firstTaskId = "task_01M97XEYRA9D1B7D0JV2Y94571";
const secondTaskId = "task_01M97XEYRA9D1B7D0JV2Y94572";
const thirdTaskId = "task_01M97XEYRA9D1B7D0JV2Y94573";
const fourthTaskId = "task_01M97XEYRA9D1B7D0JV2Y94574";
const sshBinding = "git@github.com:example/repo.git#main";
const ghRepository = "github.com/example/repo";
const helloCommand = "test -f hello.txt";
const madeUpAgent = "/tmp/kanthord-made-up-agent.sock";
const workStepList: Step[] = [helloStep, commitStep, outputStep, doneStep];

const git = (argumentList: string[]): string =>
	execFileSync("git", argumentList, {
		encoding: "utf8",
		env: {
			PATH: process.env.PATH,
			GIT_CONFIG_NOSYSTEM: "1",
			GIT_CONFIG_GLOBAL: "/dev/null",
		},
	});

const refOf = (remote: string, ref: string): string =>
	git(["-C", remote, "rev-parse", "--verify", "--quiet", ref]).trim();

const configOf = (sandbox: Sandbox, host: HostParams): string =>
	JSON.stringify({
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
		git: { ...gitIdentity, host: { github: { kind: "gh", ...host } } },
		worker: [{ kind: "coder", selector: { worker: "coder" } }],
	});

const sshSetupOf = (sandbox: Sandbox, host: HostParams = {}): SshSetup => {
	const setup = setupOf(sandbox);
	writeFileSync(setup.config, configOf(sandbox, host));
	return { ...setup, fake: fakePlaceOf(sandbox, setup.remote) };
};

const runSsh = (setup: SshSetup, env: NodeJS.ProcessEnv = {}): Promise<Run> =>
	runClient(["run", "--config", setup.config], {
		env: {
			PATH: `${setup.fake.bin}${delimiter}${process.env.PATH}`,
			FAKE_GH_LOG: setup.fake.ghLog,
			FAKE_GH_PR: setup.fake.ghPr,
			FAKE_GH_BODY: setup.fake.ghBody,
			FAKE_GH_TOKEN_LOG: setup.fake.ghToken,
			SSH_AUTH_SOCK: madeUpAgent,
			...env,
		},
	});

const jsonLineListOf = <Line>(file: string): Line[] =>
	existsSync(file)
		? lineListOf(readFileSync(file, "utf8")).map(
				(line): Line => JSON.parse(line),
			)
		: [];

const createCallListOf = (setup: SshSetup): string[][] =>
	jsonLineListOf<string[]>(setup.fake.ghLog).filter(
		(call) => call[1] === "create",
	);

const optionOf = (call: string[] | undefined, option: string): string =>
	call?.[call.indexOf(option) + 1] ?? "";

const errorOfTask = (setup: ClientSetup, taskId: string): string =>
	(
		recordListOf(setup.root, "execution").find((record) =>
			record.includes(`task_id: ${taskId}`),
		) ?? ""
	)
		.split("## Error\n")
		.at(-1)
		?.trim() ?? "";

describe("client run: a remote over ssh", {
	concurrency: clientRunLimit,
}, () => {
	before(buildImage);
	keepFailedSandbox();

	test("happy case: a task that binds a GitHub repository over ssh fetches and pushes through ssh in batch mode with the agent of ssh, and gets its pr on the repository of the binding", async () => {
		await using sandbox = await sandboxOf(workStepList);
		const setup = sshSetupOf(sandbox);
		writeTask(setup.root, {
			id: firstTaskId,
			binding: sshBinding,
			verification: [helloCommand],
		});
		const result = await runSsh(setup);
		assert.equal(result.status, 0, result.stderr);
		const [line] = outcomeListOf(result);
		assert.equal(line?.outcome, "completed");
		assert.equal(line?.pr, "https://github.com/example/repo/pull/1");
		const branch = `kanthord/${firstTaskId}`;
		assert.equal(
			git(["-C", setup.remote, "show", `${branch}:hello.txt`]),
			"hello\n",
		);
		const callList = jsonLineListOf<SshCall>(setup.fake.sshLog);
		assert.deepEqual(callList.map((call) => call.name).sort(), [
			"git-receive-pack",
			"git-upload-pack",
		]);
		for (const call of callList) {
			assert.equal(call.path, "example/repo.git");
			assert.equal(call.agent, madeUpAgent);
			assert.ok(call.argumentList.includes("BatchMode=yes"));
			assert.ok(call.argumentList.includes("ConnectTimeout=30"));
		}
		const [create] = createCallListOf(setup);
		assert.equal(optionOf(create, "--repo"), ghRepository);
		assert.equal(optionOf(create, "--base"), "main");
		assert.equal((await validate(setup.root)).status, 0);
	});

	test("edge case: the external github.repository is the target of the work and of the pr, a position that the remote does not hold ends the execution before the agent starts, the port 22 names the same repository, and a file binding with no external gets no pr", async () => {
		await using sandbox = await sandboxOf([
			...workStepList,
			...workStepList,
			...workStepList,
		]);
		const setup = sshSetupOf(sandbox);
		const main = refOf(setup.remote, "main");
		const seed = join(sandbox.directory, "epic");
		git(["clone", "--quiet", setup.remote, seed]);
		writeFileSync(join(seed, "epic.txt"), "epic\n");
		git(["-C", seed, "add", "epic.txt"]);
		git([
			"-C",
			seed,
			"-c",
			"user.name=Person",
			"-c",
			"user.email=person@example.com",
			"commit",
			"--quiet",
			"--message",
			"epic",
		]);
		git(["-C", seed, "push", "--quiet", "origin", "HEAD:refs/heads/epic"]);
		const epic = refOf(setup.remote, "epic");
		writeTask(setup.root, {
			id: firstTaskId,
			binding: sshBinding,
			verification: [helloCommand],
			externals: { "github.repository": `${sshBinding.split("#")[0]}#epic` },
		});
		writeTask(setup.root, {
			id: secondTaskId,
			binding: sshBinding,
			verification: [helloCommand],
			externals: {
				"github.repository": `${sshBinding.split("#")[0]}#nothing`,
			},
		});
		writeTask(setup.root, {
			id: thirdTaskId,
			binding: "ssh://git@github.com:22/example/repo.git#main",
			verification: [helloCommand],
		});
		writeTask(setup.root, {
			id: fourthTaskId,
			binding: `file://${setup.remote}#main`,
			verification: [helloCommand],
		});
		const result = await runSsh(setup);
		assert.equal(result.status, 0, result.stderr);
		assert.deepEqual(
			outcomeListOf(result).map((line) => [line.task_id, line.outcome]),
			[
				[firstTaskId, "completed"],
				[secondTaskId, "blocked"],
				[thirdTaskId, "completed"],
				[fourthTaskId, "completed"],
			],
		);
		const first = refOf(setup.remote, `kanthord/${firstTaskId}`);
		assert.equal(refOf(setup.remote, `${first}^`), epic);
		assert.notEqual(epic, main);
		assert.ok(
			errorOfTask(setup, secondTaskId).startsWith(
				"error.repository.position.missing",
			),
			errorOfTask(setup, secondTaskId),
		);
		assert.deepEqual(
			createCallListOf(setup).map((call) => [
				optionOf(call, "--head"),
				optionOf(call, "--repo"),
				optionOf(call, "--base"),
			]),
			[
				[`kanthord/${firstTaskId}`, ghRepository, "epic"],
				[`kanthord/${thirdTaskId}`, ghRepository, "main"],
			],
		);
		assert.equal(requestListOf(sandbox).length, workStepList.length * 3);
	});

	test("edge case: gh takes GH_TOKEN from the variable that client.json names, else the GH_TOKEN of the client or none, and a named variable that the client does not hold stops the client before it takes a task", async () => {
		await using sandbox = await sandboxOf([
			...workStepList,
			...workStepList,
			...workStepList,
		]);
		const setup = sshSetupOf(sandbox, { variable: "KANTHORD_E2E_GH" });
		const caseList = [
			{
				host: { variable: "KANTHORD_E2E_GH" },
				env: { KANTHORD_E2E_GH: "from-variable", GH_TOKEN: "from-shell" },
				token: "from-variable",
			},
			{ host: {}, env: { GH_TOKEN: "from-shell" }, token: "from-shell" },
			{ host: {}, env: { GH_TOKEN: undefined }, token: null },
		];
		for (const [position, item] of caseList.entries()) {
			const taskId = [firstTaskId, secondTaskId, thirdTaskId][position] ?? "";
			writeFileSync(setup.config, configOf(sandbox, item.host));
			writeTask(setup.root, {
				id: taskId,
				binding: sshBinding,
				verification: [helloCommand],
			});
			const result = await runSsh(setup, item.env);
			assert.equal(result.status, 0, result.stderr);
			const tokenList = jsonLineListOf<string | null>(setup.fake.ghToken);
			assert.deepEqual(tokenList.at(-1), item.token, JSON.stringify(item));
		}
		writeFileSync(
			setup.config,
			configOf(sandbox, { variable: "KANTHORD_E2E_GH" }),
		);
		writeTask(setup.root, {
			id: fourthTaskId,
			binding: sshBinding,
			verification: [helloCommand],
		});
		const refused = await runSsh(setup, { KANTHORD_E2E_GH: undefined });
		assert.equal(refused.status, 1);
		assert.match(
			refused.stderr,
			/error\.git_host\.variable\.missing \{"name":"KANTHORD_E2E_GH"\}/,
		);
		assert.equal(runtimeOf(setup.root, fourthTaskId).status, 1);
	});
});
