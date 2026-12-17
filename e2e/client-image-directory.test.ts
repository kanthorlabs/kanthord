import assert from "node:assert/strict";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { before, describe, test } from "node:test";
import { buildImage } from "./support/agent.ts";
import { recordListOf } from "./support/client.ts";
import {
	bashStepOf,
	clientRunLimit,
	errorOf,
	fileBindingOf,
	firstTaskId,
	git,
	helloCommand,
	lineListOf,
	outcomeListOf,
	secondTaskId,
	setupOf,
	toolResultTextOf,
	validate,
	workStepList,
	writeTask,
} from "./support/client-run.ts";
import {
	containerListOn,
	keepFailedSandbox,
	sandboxOf,
} from "./support/sandbox.ts";
import { requestListOf } from "./support/transcript.ts";
import {
	buildWorkImage,
	containerConfigOf,
	fileImageDirectory,
	imageDirectory,
	insideImageDirectory,
	otherImageDirectory,
	removeWorkImage,
	runOn,
} from "./support/work-image.ts";

const probeCommand =
	"readlink /work && pwd -P && cat /sys/fs/cgroup/memory.max /sys/fs/cgroup/cpu.max";

describe("client run with a working directory inside the image", {
	concurrency: clientRunLimit,
}, () => {
	before(buildImage);
	keepFailedSandbox();

	test("happy case: the agent works in the directory of the image through the link /work, with the memory and the CPUs of client.json, and the task completes", async (t) => {
		await using sandbox = await sandboxOf([
			bashStepOf(probeCommand),
			...workStepList,
		]);
		const setup = setupOf(sandbox, {
			override: containerConfigOf(sandbox.network, imageDirectory),
		});
		const image = await buildWorkImage(setup);
		t.after(() => removeWorkImage(image));
		writeTask(setup.root, {
			id: firstTaskId,
			binding: fileBindingOf(setup),
			verification: [helloCommand],
		});
		const result = await runOn(setup, image.plain);
		assert.equal(result.status, 0, result.stderr);
		assert.equal(outcomeListOf(result)[0]?.outcome, "completed");
		assert.deepEqual(lineListOf(toolResultTextOf(sandbox, probeCommand)), [
			imageDirectory,
			imageDirectory,
			"536870912",
			"150000 100000",
		]);
		const executionDirectory = join(setup.client, "execution");
		const [execution, ...otherExecution] = readdirSync(executionDirectory);
		assert.deepEqual(otherExecution, []);
		assert.equal(
			existsSync(join(executionDirectory, execution ?? "", "work")),
			false,
		);
		assert.ok(
			lineListOf(
				git(["--git-dir", setup.remote, "log", "--all", "--format=%s"]),
			).includes("work"),
		);
		await validate(setup.root);
		assert.deepEqual(await containerListOn(sandbox), []);
	});

	test("edge case: an image that holds /work, a path that is no directory, a directory inside the repository and a HEAD that is not the commit of the binding each block the task before the agent starts", async (t) => {
		await using sandbox = await sandboxOf([]);
		const base = setupOf(sandbox);
		const image = await buildWorkImage(base);
		t.after(() => removeWorkImage(image));
		const commit = git(["--git-dir", base.remote, "rev-parse", "main"]).trim();
		const blockedList = [
			{
				name: "with-work",
				path: imageDirectory,
				image: image.withWork,
				error: `error.container.directory.unusable\n${JSON.stringify({ path: "/work", reason: "exists" })}`,
			},
			{
				name: "file",
				path: fileImageDirectory,
				image: image.plain,
				error: `error.container.directory.unusable\n${JSON.stringify({ path: fileImageDirectory, reason: "not_a_directory" })}`,
			},
			{
				name: "inside",
				path: insideImageDirectory,
				image: image.plain,
				error: `error.repository.head.mismatch\n${JSON.stringify({ head: "", commit })}`,
			},
			{
				name: "other-head",
				path: otherImageDirectory,
				image: image.plain,
				error: `error.repository.head.mismatch\n${JSON.stringify({ head: image.otherHead, commit })}`,
			},
		];
		for (const item of blockedList) {
			const setup = setupOf(sandbox, {
				name: item.name,
				override: containerConfigOf(sandbox.network, item.path),
			});
			writeTask(setup.root, {
				id: secondTaskId,
				binding: fileBindingOf(base),
				verification: [helloCommand],
			});
			const result = await runOn(setup, item.image);
			assert.equal(result.status, 0, result.stderr);
			assert.equal(outcomeListOf(result)[0]?.outcome, "blocked", item.name);
			const [execution] = recordListOf(setup.root, "execution");
			assert.ok(
				errorOf(execution ?? "").startsWith(item.error),
				`${item.name}: ${errorOf(execution ?? "")}`,
			);
			await validate(setup.root);
		}
		assert.deepEqual(requestListOf(sandbox), []);
		assert.deepEqual(await containerListOn(sandbox), []);
	});
});
