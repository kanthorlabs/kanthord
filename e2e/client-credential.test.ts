import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { before, describe, test } from "node:test";
import { buildImage, type Run, runClient } from "./support/agent.ts";
import {
	type ClientSetup,
	commitStep,
	doneStep,
	errorOf,
	fileBindingOf,
	gitIdentity,
	helloStep,
	outcomeListOf,
	outputStep,
	recordListOf,
	runtimeOf,
	setupOf,
	validate,
	writeTask,
} from "./support/client.ts";
import {
	keepFailedSandbox,
	type Sandbox,
	type Step,
	sandboxOf,
} from "./support/sandbox.ts";
import { requestListOf } from "./support/transcript.ts";

interface CredentialParams {
	directory?: string;
	credential?: Record<string, string>;
}

const clientRunLimit = 2;
const firstTaskId = "task_01M97XEYRA9D1B7D0JV2Y94581";
const secondTaskId = "task_01M97XEYRA9D1B7D0JV2Y94582";
const helloCommand = "test -f hello.txt";
const madeUpKey = "sk-ant-kanthord-made-up-key-0001";
const warningCode = "warning.container.credential.shared_directory";
const fileCredential = { kind: "file", path: "/credential/auth.json" };
const workStepList: Step[] = [helloStep, commitStep, outputStep, doneStep];

const credentialDirectoryOf = (sandbox: Sandbox, name: string): string => {
	const directory = join(sandbox.directory, name);
	mkdirSync(directory);
	writeFileSync(
		join(directory, "auth.json"),
		JSON.stringify({ anthropic: { type: "api_key", key: madeUpKey } }),
	);
	return directory;
};

const configOf = (sandbox: Sandbox, params: CredentialParams): string =>
	JSON.stringify({
		version: 1,
		directory: "client",
		mission: { kind: "file", root: "root" },
		llm: {
			model: "anthropic/claude-sonnet-4-6",
			thinking: "off",
			variables: [],
			base_url: `http://${sandbox.fake}:8080`,
			...(params.credential === undefined
				? {}
				: { credential: params.credential }),
		},
		platform: {
			container: {
				network: sandbox.network,
				...(params.directory === undefined
					? {}
					: { credential: params.directory }),
			},
		},
		git: gitIdentity,
		worker: [{ kind: "coder", selector: { worker: "coder" } }],
	});

const credentialSetupOf = (
	sandbox: Sandbox,
	params: CredentialParams,
): ClientSetup => {
	const setup = setupOf(sandbox);
	writeFileSync(setup.config, configOf(sandbox, params));
	return setup;
};

const runOf = (setup: ClientSetup): Promise<Run> =>
	runClient(["run", "--config", setup.config], {
		env: { ANTHROPIC_API_KEY: undefined },
	});

const writeHello = (setup: ClientSetup, id: string): void => {
	writeTask(setup.root, {
		id,
		binding: fileBindingOf(setup),
		verification: [helloCommand],
	});
};

describe("client run: the credential of the model provider", {
	concurrency: clientRunLimit,
}, () => {
	before(buildImage);
	keepFailedSandbox();

	test("happy case: a task completes with the key that only the credential file of client.json holds", async () => {
		await using sandbox = await sandboxOf(workStepList);
		const setup = credentialSetupOf(sandbox, {
			directory: credentialDirectoryOf(sandbox, "credential"),
			credential: fileCredential,
		});
		writeHello(setup, firstTaskId);
		const result = await runOf(setup);
		assert.equal(result.status, 0, result.stderr);
		assert.equal(result.stderr, "");
		assert.equal(outcomeListOf(result)[0]?.outcome, "completed");
		assert.equal(requestListOf(sandbox).length, workStepList.length);
		assert.equal((await validate(setup.root)).status, 0);
	});

	test("edge case: a credential of another kind or outside /credential is refused before a task is taken, and a credential with no credential directory ends the execution with no request", async () => {
		await using sandbox = await sandboxOf([]);
		const setup = credentialSetupOf(sandbox, {});
		writeHello(setup, firstTaskId);
		const refusedList = [
			{
				credential: { kind: "binding", path: "/credential/auth.json" },
				path: '["llm","credential","kind"]',
			},
			{
				credential: { kind: "file", path: "/work/auth.json" },
				path: '["llm","credential","path"]',
			},
		];
		for (const [position, item] of refusedList.entries()) {
			writeFileSync(
				setup.config,
				configOf(sandbox, {
					directory: credentialDirectoryOf(sandbox, `credential-${position}`),
					credential: item.credential,
				}),
			);
			const result = await runOf(setup);
			assert.equal(result.status, 1, result.stderr);
			assert.ok(
				result.stderr.includes(
					`error.client.config.invalid {"path":${item.path}}`,
				),
				result.stderr,
			);
			assert.equal(runtimeOf(setup.root, firstTaskId).status, 1);
		}
		writeFileSync(
			setup.config,
			configOf(sandbox, { credential: fileCredential }),
		);
		const result = await runOf(setup);
		assert.equal(result.status, 0, result.stderr);
		assert.equal(outcomeListOf(result)[0]?.outcome, "blocked");
		const [execution] = recordListOf(setup.root, "execution");
		assert.equal(
			errorOf(execution ?? ""),
			`error.container.credential.unmounted\n${JSON.stringify({ path: fileCredential.path })}`,
		);
		assert.deepEqual(requestListOf(sandbox), []);
	});

	test("edge case: a credential directory with a second entry warns once for each start of the client, also with two tasks", async () => {
		await using sandbox = await sandboxOf([...workStepList, ...workStepList]);
		const directory = credentialDirectoryOf(sandbox, "credential");
		writeFileSync(join(directory, "settings.json"), "{}");
		const setup = credentialSetupOf(sandbox, {
			directory,
			credential: fileCredential,
		});
		writeHello(setup, firstTaskId);
		writeHello(setup, secondTaskId);
		const result = await runOf(setup);
		assert.equal(result.status, 0, result.stderr);
		assert.deepEqual(
			outcomeListOf(result).map((line) => line.outcome),
			["completed", "completed"],
		);
		assert.equal(
			result.stderr,
			`${warningCode} ${JSON.stringify({ source: directory, entry: "settings.json", count: 1 })}\n`,
		);
	});
});
