import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { before, describe, test } from "node:test";
import {
	agent,
	buildImage,
	containerListOn,
	errorLineOf,
	fakeModel,
	hasContainer,
	isRunning,
	podman,
	promptArgumentList,
	repository,
	requestListOf,
	type Sandbox,
	type Step,
	sessionFileListOf,
	startAgent,
	stopLimit,
	systemTextOf,
	toolResultOf,
	uniqueId,
	waitForFile,
	withSandbox,
} from "./support/agent.ts";

const usageText = "Usage:";
const finalText = "I wrote hello.txt.";
const helloText = "hello from the agent\n";

const sleepStepOf = (marker: string): Step => ({
	tool: "bash",
	input: { command: `touch /work/${marker} && sleep 60` },
});

const assertNoContainer = async (sandbox: Sandbox): Promise<void> => {
	assert.deepEqual(await containerListOn(sandbox), []);
};

describe("agent", { concurrency: true }, () => {
	before(buildImage);

	test("happy case: the agent completes a prompt that calls a tool, in a container", async () => {
		await withSandbox(
			[
				{ tool: "write", input: { path: "hello.txt", content: helloText } },
				{ text: finalText },
			],
			async (sandbox) => {
				const run = await agent(
					promptArgumentList(sandbox, { prompt: "Write hello.txt." }),
				);
				assert.equal(run.status, 0, run.stderr);
				assert.equal(run.stdout.trim(), finalText);
				assert.equal(
					readFileSync(join(sandbox.work, "hello.txt"), "utf8"),
					helloText,
				);
				assert.equal(sessionFileListOf(sandbox).length, 1);
				const [first, second] = requestListOf(sandbox);
				assert.match(JSON.stringify(first?.messageList), /Write hello\.txt\./);
				const result = toolResultOf(second, "toolu_1");
				assert.ok(result, "the fake received the result of the tool");
				assert.notEqual(result.is_error, true);
				await assertNoContainer(sandbox);
			},
		);
	});

	test("edge case: a codemode script calls the default tools and reaches the models of the session", async () => {
		await withSandbox(
			[
				{
					tool: "codemode",
					input: {
						code: [
							'await tools.write({ path: "code.txt", content: "from codemode" });',
							'const file = await tools.read({ path: "code.txt" });',
							'const available = await models.getAvailableOfType("classifier");',
							"return { file, models: typeof models, available };",
						].join("\n"),
					},
				},
				{ text: "done" },
			],
			async (sandbox) => {
				const run = await agent(promptArgumentList(sandbox));
				assert.equal(run.status, 0, run.stderr);
				assert.equal(
					readFileSync(join(sandbox.work, "code.txt"), "utf8"),
					"from codemode",
				);
				const [first, second] = requestListOf(sandbox);
				assert.deepEqual(first?.toolNameList.toSorted(), [
					"bash",
					"codemode",
					"edit",
					"read",
					"write",
				]);
				const result = toolResultOf(second, "toolu_1");
				assert.notEqual(result?.is_error, true);
				const output = JSON.stringify(result);
				assert.match(output, /from codemode/);
				assert.match(output, /\\"models\\":\s*\\"object\\"/);
				assert.match(output, /\\"available\\":\s*\[\]/);
			},
		);
	});

	test("edge case: the container sees only what is mounted, and a mount is read-only unless it says rw, also when it says ro", async () => {
		const hostFile = join(repository, "package.json");
		const host = readFileSync(hostFile, "utf8");
		await withSandbox(
			[
				{ tool: "read", input: { path: hostFile } },
				{
					tool: "write",
					input: { path: "/config/models.json", content: "changed" },
				},
				{
					tool: "write",
					input: { path: "/explicit/models.json", content: "changed" },
				},
				{ text: "done" },
			],
			async (sandbox) => {
				const modelFile = join(sandbox.config, "models.json");
				const modelText = readFileSync(modelFile, "utf8");
				const run = await agent(
					promptArgumentList(sandbox, {
						runOptionList: ["--mount", ` ${sandbox.config}:/explicit:ro `],
					}),
				);
				assert.equal(run.status, 0, run.stderr);
				const [, second, third, fourth] = requestListOf(sandbox);
				const readResult = toolResultOf(second, "toolu_1");
				assert.equal(readResult?.is_error, true);
				assert.doesNotMatch(JSON.stringify(readResult), /packageManager/);
				assert.equal(toolResultOf(third, "toolu_2")?.is_error, true);
				assert.equal(toolResultOf(fourth, "toolu_3")?.is_error, true);
				assert.equal(readFileSync(modelFile, "utf8"), modelText);
				assert.equal(readFileSync(hostFile, "utf8"), host);
			},
		);
	});

	test("edge case: the working directory is not trusted, and only its own context file loads", async () => {
		await withSandbox([{ text: "done" }], async (sandbox) => {
			const project = join(sandbox.work, "project");
			const piDirectory = join(project, ".pi");
			mkdirSync(join(piDirectory, "extensions"), { recursive: true });
			mkdirSync(join(piDirectory, "skills", "probe"), { recursive: true });
			writeFileSync(
				join(sandbox.work, "AGENTS.md"),
				"kanthord-parent-context\n",
			);
			writeFileSync(join(project, "AGENTS.md"), "kanthord-own-context\n");
			writeFileSync(
				join(piDirectory, "extensions", "marker.ts"),
				[
					'import { writeFileSync } from "node:fs";',
					"export default () => {",
					'\twriteFileSync("/work/marker", "loaded");',
					"};",
					"",
				].join("\n"),
			);
			writeFileSync(join(piDirectory, "SYSTEM.md"), "kanthord-system-file\n");
			writeFileSync(
				join(piDirectory, "APPEND_SYSTEM.md"),
				"kanthord-append-file\n",
			);
			writeFileSync(
				join(piDirectory, "skills", "probe", "SKILL.md"),
				"---\nname: probe\ndescription: kanthord-skill-description\n---\n\nProbe.\n",
			);
			const run = await agent(
				promptArgumentList(sandbox, { directory: "/work/project" }),
			);
			assert.equal(run.status, 0, run.stderr);
			assert.equal(existsSync(join(sandbox.work, "marker")), false);
			const system = systemTextOf(requestListOf(sandbox)[0]);
			assert.match(system, /kanthord-own-context/);
			for (const text of [
				"kanthord-parent-context",
				"kanthord-system-file",
				"kanthord-append-file",
				"kanthord-skill-description",
			]) {
				assert.doesNotMatch(system, new RegExp(text));
			}
		});
	});

	test("edge case: a failed agent run exits with the error code of its failure", async () => {
		await withSandbox([{ status: 400 }], async (sandbox) => {
			writeFileSync(join(sandbox.config, "malformed.json"), "{");
			const caseList = [
				{ params: {}, code: "error.agent.prompt.failed" },
				{
					params: { model: "fake/unknown-model" },
					code: "error.agent.model.unknown",
				},
				{
					params: { modelFile: "/config/missing.json" },
					code: "error.agent.model.unknown",
				},
				{
					params: { modelFile: "/config/malformed.json" },
					code: "error.agent.model.unknown",
				},
			];
			for (const item of caseList) {
				const run = await agent(promptArgumentList(sandbox, item.params));
				assert.equal(run.status, 1, JSON.stringify(item));
				assert.match(errorLineOf(run), new RegExp(`^${item.code}`));
				assert.equal(run.stdout, "");
			}
			await assertNoContainer(sandbox);
		});
	});

	test("edge case: a usage error exits with 2 and the usage text", async () => {
		const promptOptionList = [
			"--models",
			"/config/models.json",
			"--directory",
			"/work",
			"--session",
			"/session",
		];
		const caseList = [
			[],
			["unknown"],
			["prompt", "--model", fakeModel, ...promptOptionList],
			["prompt", "--model", fakeModel, ...promptOptionList, "  "],
			["prompt", ...promptOptionList, "Do the task."],
			["prompt", "--model", "fake", ...promptOptionList, "Do the task."],
			["prompt", "--model", fakeModel, "--unknown", "Do the task."],
			["stop"],
			["stop", "one", "two"],
			["run"],
			["run", "--"],
			["run", "--unknown", "--", "prompt"],
			["image", "extra"],
		];
		for (const argumentList of caseList) {
			const run = await agent(argumentList);
			assert.equal(run.status, 2, JSON.stringify(argumentList));
			assert.match(run.stderr, new RegExp(usageText));
		}
	});

	test("edge case: a refused mount or network starts no container", async () => {
		await withSandbox([], async (sandbox) => {
			const source = sandbox.config;
			const caseList = [
				{
					option: ["--mount", source],
					code: "error.container.mount.malformed",
				},
				{
					option: ["--mount", `${source}:`],
					code: "error.container.mount.malformed",
				},
				{
					option: ["--mount", `${source}:config`],
					code: "error.container.mount.malformed",
				},
				{
					option: ["--mount", `${source}:/config:xx`],
					code: "error.container.mount.malformed",
				},
				{
					option: ["--mount", `${source}:/config:rw:rw`],
					code: "error.container.mount.malformed",
				},
				{
					option: ["--mount", `${join(source, "missing")}:/config`],
					code: "error.container.mount.source_missing",
				},
				{
					option: ["--network", `kanthord-missing-${sandbox.id}`],
					code: "error.container.network.unknown",
				},
			];
			for (const item of caseList) {
				const name = `kanthord-refused-${uniqueId()}`;
				const run = await agent([
					"run",
					"--name",
					name,
					...item.option,
					"--",
					"prompt",
					"--model",
					fakeModel,
					"--models",
					"/config/models.json",
					"--directory",
					"/",
					"--session",
					"/tmp",
					"Do the task.",
				]);
				assert.equal(run.status, 1, JSON.stringify(item));
				assert.match(errorLineOf(run), new RegExp(`^${item.code}`));
				assert.equal(await hasContainer(name), false);
			}
			assert.deepEqual(requestListOf(sandbox), []);
		});
	});

	test("edge case: a missing part exits with the error code of the part", async () => {
		await withSandbox([], async (sandbox) => {
			const runArgumentList = promptArgumentList(sandbox);
			const missingImage = await agent(runArgumentList, {
				env: { KANTHORD_AGENT_IMAGE: `kanthord-missing-${sandbox.id}` },
			});
			assert.equal(missingImage.status, 1);
			assert.match(
				errorLineOf(missingImage),
				/^error\.container\.image\.missing/,
			);
			const noPathList = [runArgumentList, ["stop", "anything"], ["image"]];
			for (const argumentList of noPathList) {
				const run = await agent(argumentList, {
					env: { PATH: sandbox.directory },
				});
				assert.equal(run.status, 1, JSON.stringify(argumentList));
				assert.match(
					errorLineOf(run),
					/^error\.container\.engine\.unavailable/,
				);
			}
			const outside = await agent([
				"prompt",
				"--model",
				fakeModel,
				"--models",
				join(sandbox.config, "models.json"),
				"--directory",
				sandbox.work,
				"--session",
				sandbox.session,
				"Do the task.",
			]);
			assert.equal(outside.status, 1);
			assert.match(errorLineOf(outside), /^error\.agent\.container\.required/);
			assert.deepEqual(requestListOf(sandbox), []);
			assert.deepEqual(sessionFileListOf(sandbox), []);
			await assertNoContainer(sandbox);
		});
	});

	test("edge case: a signal to the run command stops the agent run within the limit", async () => {
		await withSandbox(
			[sleepStepOf("marker-1"), sleepStepOf("marker-2")],
			async (sandbox) => {
				const signalList: NodeJS.Signals[] = ["SIGTERM", "SIGINT"];
				for (const [position, signal] of signalList.entries()) {
					const marker = join(sandbox.work, `marker-${position + 1}`);
					const agentRun = startAgent(promptArgumentList(sandbox));
					await waitForFile(marker);
					const start = Date.now();
					agentRun.child.kill(signal);
					const run = await agentRun.result;
					assert.ok(Date.now() - start < stopLimit, signal);
					assert.equal(run.status, 1, signal);
					assert.match(errorLineOf(run), /^error\.agent\.prompt\.stopped/);
					assert.equal(sessionFileListOf(sandbox).length, position + 1);
					await assertNoContainer(sandbox);
				}
			},
		);
	});

	test("edge case: the stop command stops a named agent run", async () => {
		await withSandbox([sleepStepOf("marker")], async (sandbox) => {
			const name = `kanthord-run-${sandbox.id}`;
			const agentRun = startAgent(
				promptArgumentList(sandbox, { runOptionList: ["--name", name] }),
			);
			await waitForFile(join(sandbox.work, "marker"));
			const start = Date.now();
			const stop = await agent(["stop", name]);
			const run = await agentRun.result;
			assert.ok(Date.now() - start < stopLimit);
			assert.equal(stop.status, 0, stop.stderr);
			assert.equal(stop.stdout, "");
			assert.equal(run.status, 1);
			assert.match(errorLineOf(run), /^error\.agent\.prompt\.stopped/);
			assert.equal(sessionFileListOf(sandbox).length, 1);
			await assertNoContainer(sandbox);
		});
	});

	test("edge case: an agent run that does not stop in the limit is killed", async () => {
		await withSandbox([sleepStepOf("marker")], async (sandbox) => {
			const name = `kanthord-run-${sandbox.id}`;
			const agentRun = startAgent(
				promptArgumentList(sandbox, { runOptionList: ["--name", name] }),
			);
			await waitForFile(join(sandbox.work, "marker"));
			const freeze = await podman(["kill", "--signal", "STOP", name]);
			assert.equal(freeze.status, 0, freeze.stderr);
			const start = Date.now();
			const stop = await agent(["stop", name]);
			assert.ok(Date.now() - start >= stopLimit);
			assert.equal(stop.status, 0, stop.stderr);
			const run = await agentRun.result;
			assert.equal(run.status, 1);
			assert.match(errorLineOf(run), /^error\.container\.command\.killed/);
			assert.equal(sessionFileListOf(sandbox).length, 1);
			await assertNoContainer(sandbox);
		});
	});

	test("edge case: a refused name leaves the running agent run and the fake alone", async () => {
		await withSandbox([sleepStepOf("marker")], async (sandbox) => {
			const name = `kanthord-run-${sandbox.id}`.padEnd(64, "x");
			const agentRun = startAgent(
				promptArgumentList(sandbox, { runOptionList: ["--name", name] }),
			);
			await waitForFile(join(sandbox.work, "marker"));
			const caseList = [
				{
					argumentList: promptArgumentList(sandbox, {
						runOptionList: [`--name=${name}x`],
					}),
					code: "error.container.name.malformed",
				},
				{
					argumentList: promptArgumentList(sandbox, {
						runOptionList: ["--name", "agent_run"],
					}),
					code: "error.container.name.malformed",
				},
				{
					argumentList: promptArgumentList(sandbox, {
						runOptionList: ["--name=-agent"],
					}),
					code: "error.container.name.malformed",
				},
				{
					argumentList: promptArgumentList(sandbox, {
						runOptionList: ["--name", ".agent"],
					}),
					code: "error.container.name.malformed",
				},
				{
					argumentList: promptArgumentList(sandbox, {
						runOptionList: ["--name", ` ${name} `],
					}),
					code: "error.container.name.taken",
				},
				{
					argumentList: promptArgumentList(sandbox, {
						runOptionList: ["--name", sandbox.fake],
					}),
					code: "error.container.name.taken",
				},
				{
					argumentList: ["stop", "agent_run"],
					code: "error.container.name.malformed",
				},
				{
					argumentList: ["stop", `kanthord-none-${sandbox.id}`],
					code: "error.container.name.unknown",
				},
				{
					argumentList: ["stop", sandbox.fake],
					code: "error.container.name.unknown",
				},
			];
			for (const item of caseList) {
				const run = await agent(item.argumentList);
				assert.equal(run.status, 1, JSON.stringify(item));
				assert.match(errorLineOf(run), new RegExp(`^${item.code}`));
			}
			assert.equal(await isRunning(name), true);
			assert.equal(await isRunning(sandbox.fake), true);
			assert.deepEqual(await containerListOn(sandbox), [name]);
			const stop = await agent(["stop", name]);
			assert.equal(stop.status, 0, stop.stderr);
			await agentRun.result;
			const again = await agent(["stop", name]);
			assert.equal(again.status, 1);
			assert.match(errorLineOf(again), /^error\.container\.name\.unknown/);
		});
	});
});
