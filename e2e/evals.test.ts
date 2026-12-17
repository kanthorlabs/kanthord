import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { delimiter, join } from "node:path";
import { before, describe, test } from "node:test";
import { buildImage, repository, start } from "./support/agent.ts";
import {
	commitStep,
	doneStep,
	helloStep,
	outputStep,
	setupOf,
} from "./support/client.ts";
import { fakePlaceOf } from "./support/host.ts";
import { keepFailedSandbox, sandboxOf } from "./support/sandbox.ts";

const helloScript = join(repository, "evals", "src", "hello.ts");
const madeUpKey = "sk-ant-kanthord-made-up-key-0002";

describe("evals: the scenario hello", () => {
	before(buildImage);
	keepFailedSandbox();

	test("happy case: hello.ts runs the scenario with the credential file and a remote over ssh, the task completes with its pr, the root validates, and the output names the variant", async () => {
		await using sandbox = await sandboxOf([
			helloStep,
			commitStep,
			outputStep,
			doneStep,
		]);
		const setup = setupOf(sandbox);
		const fake = fakePlaceOf(sandbox, setup.remote);
		const credential = join(sandbox.directory, "credential");
		mkdirSync(credential);
		writeFileSync(
			join(credential, "auth.json"),
			JSON.stringify({ anthropic: { type: "api_key", key: madeUpKey } }),
		);
		const run = await start(
			helloScript,
			[
				"--model",
				"anthropic/claude-sonnet-4-6:off",
				"--credential",
				join(credential, "auth.json"),
				"--repository",
				"example/repo",
				"--base",
				"main",
				"--base-url",
				`http://${sandbox.fake}:8080`,
				"--network",
				sandbox.network,
				"--directory",
				join(sandbox.directory, "evals"),
			],
			{
				env: {
					PATH: `${fake.bin}${delimiter}${process.env.PATH}`,
					FAKE_GH_LOG: fake.ghLog,
					FAKE_GH_PR: fake.ghPr,
					FAKE_GH_BODY: fake.ghBody,
					ANTHROPIC_API_KEY: undefined,
					E2E_GH_TOKEN: undefined,
				},
			},
		).result;
		assert.equal(run.status, 0, run.stderr);
		const summary = JSON.parse(run.stdout.trim());
		assert.equal(summary.outcome, "completed");
		assert.equal(summary.pr, "https://github.com/example/repo/pull/1");
		assert.equal(summary.valid, true);
		assert.equal(summary.model, "anthropic/claude-sonnet-4-6:off");
		assert.match(
			summary.revision,
			/^([0-9a-f]{40}|[0-9a-f]{64})(-dirty)?$|^unknown$/,
		);
		assert.equal(
			summary.directory.startsWith(join(sandbox.directory, "evals")),
			true,
		);
	});
});
