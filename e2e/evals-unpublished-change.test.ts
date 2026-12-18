import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { buildImage, podman, uniqueId } from "./support/agent.ts";
import { commitStep, doneStep, outputStep } from "./support/client.ts";
import {
	clientFileOf,
	executionStepList,
	type GradeFile,
	gradeIn,
	makeDeepsweSet,
	makeRecord,
	makeSet,
	recordRequirement,
	removeScenarioImage,
	runEvaluation,
	slotDirectoryOf,
	sonnet,
	writeJson,
} from "./support/evaluation.ts";
import {
	type HarborTask,
	harborTaskOf,
	noRewardFile,
} from "./support/harbor.ts";
import { reportIn, runReport, variantIn } from "./support/report.ts";
import {
	type HeldSandbox,
	keepFailedSandbox,
	type Step,
	sandboxOf,
} from "./support/sandbox.ts";
import {
	failToPass,
	passToPass,
	referenceStepList,
	remoteGit,
	writeStepOf,
} from "./support/scenario.ts";

interface KeyedArm {
	key: string;
	verification: string[];
}

interface SlotParams {
	run: string;
	scenario: string;
}

interface KeyedArmParams {
	sandbox: HeldSandbox;
	nameList: string[];
}

const madeNameList: string[] = [];
const failingCommand = "test -f nothing.txt";
const bundleFile = "unpublished-change.bundle";
const wrongSumAllText =
	"export const sumAll = (list: number[]): number => list.length;\n";

const resultMapOf = (
	nameList: string[],
	result: string,
): Record<string, string> =>
	Object.fromEntries(nameList.map((name) => [name, result]));

const bundlePathOf = (slot: string, grade: GradeFile): string =>
	join(slot, "client", "execution", grade.execution_id ?? "", bundleFile);

const bundleHeadOf = (bundle: string): string =>
	remoteGit(join(bundle, ".."), ["bundle", "list-heads", bundle])
		.trim()
		.split(" ")[0] ?? "";

const keyedArmOf = (arm: KeyedArm, params: KeyedArmParams) => ({
	name: arm.key,
	format: {
		kind: "record",
		path: makeRecord(join(params.sandbox.directory, arm.key), {
			nameList: params.nameList,
			requirement: `${recordRequirement} ${arm.key}`,
			worker: "coder",
			verification: arm.verification,
		}),
	},
	workflow: "coder",
});

const keyList = ["key-a", "key-b", "key-c", "key-d"];

const slotListOf = (params: SlotParams): string[] =>
	keyList.map((arm) =>
		slotDirectoryOf(params.run, {
			scenario: params.scenario,
			arm,
			model: sonnet,
			number: 1,
		}),
	);

const removeDeepsweImage = async (task: HarborTask): Promise<void> => {
	await podman([
		"rmi",
		"--force",
		"--ignore",
		task.image,
		...["agent", "verifier", "tests"].map(
			(kind) => `kanthord-scenario-${task.id}-${kind}`,
		),
	]);
};

describe("evals: the unpublished change of an execution", () => {
	before(buildImage);
	after(() => removeScenarioImage(madeNameList));
	keepFailedSandbox();

	test("happy case: an execution whose verification fails keeps its commits, and the runner grades them as its unpublished change, with no published branch and no change of the pass rate", async () => {
		await using sandbox = await sandboxOf(executionStepList);
		const name = `a-${uniqueId()}`;
		madeNameList.push(name);
		const record = makeRecord(sandbox.directory, {
			nameList: [name],
			requirement: recordRequirement,
			worker: "coder",
			verification: [failingCommand],
		});
		const { run, directory } = await runEvaluation({
			file: writeJson(join(sandbox.directory, "evaluation.json"), {
				version: 1,
				set: { kind: "directory", path: makeSet(sandbox.directory, [name]) },
				arm: [
					{
						name: "f1",
						format: { kind: "record", path: record },
						workflow: "coder",
					},
				],
				model: [sonnet],
				repetition: 1,
			}),
			client: clientFileOf(sandbox),
			directory: join(sandbox.directory, "evals"),
		});
		assert.equal(run.status, 0, run.stderr);
		const slot = slotDirectoryOf(directory, {
			scenario: name,
			arm: "f1",
			model: sonnet,
			number: 1,
		});
		const grade = gradeIn(slot);
		assert.equal(grade.result, "unpublished");
		assert.equal(grade.commit, undefined);
		const change = grade.unpublished_change;
		assert.equal(change?.result, "passed");
		assert.deepEqual(change?.fail_to_pass, resultMapOf(failToPass, "passed"));
		assert.deepEqual(change?.pass_to_pass, resultMapOf(passToPass, "passed"));
		assert.equal(change?.error, undefined);
		assert.ok((change?.started_at ?? 1) <= (change?.ended_at ?? 0));
		const bundle = bundlePathOf(slot, grade);
		assert.ok(existsSync(bundle), bundle);
		assert.equal(bundleHeadOf(bundle), change?.commit);
		assert.equal(existsSync(join(slot, "change.bundle")), false);
		assert.equal(existsSync(join(slot, "remote.git")), false);
		const reported = await runReport([directory]);
		assert.equal(reported.status, 0, reported.stderr);
		const variant = variantIn(reportIn(directory), {
			arm: "f1",
			model: sonnet,
		});
		assert.deepEqual(variant.count, {
			passed: 0,
			failed: 0,
			unpublished: 1,
			left_out: 0,
		});
		assert.equal(variant.pass_rate, 0);
		assert.deepEqual(variant.cell, {
			aligned: 0,
			weak: 0,
			strict: 1,
			missed: 0,
			unverified: 0,
		});
	});

	test("edge case: an execution that commits nothing or publishes keeps no unpublished change, a failing change is failed, and a verifier that writes no reward gives the error with the commit, counted with no cell", async (t) => {
		const armList: KeyedArm[] = keyList.map((key) => ({
			key,
			verification: key === "key-c" ? ["true"] : [failingCommand],
		}));
		const scriptByKey: Record<string, Step[]> = {
			"key-a": [outputStep, doneStep],
			"key-b": [
				writeStepOf("src/sum-all.ts", wrongSumAllText),
				commitStep,
				outputStep,
				doneStep,
			],
			"key-c": executionStepList,
			"key-d": [
				writeStepOf(noRewardFile, "no reward\n"),
				...referenceStepList,
				outputStep,
				doneStep,
			],
		};
		await using sandbox = await sandboxOf(scriptByKey);
		const task = await harborTaskOf(sandbox.directory);
		t.after(() => removeDeepsweImage(task));
		const set = makeDeepsweSet(sandbox.directory, [task]);
		const { run, directory } = await runEvaluation({
			file: writeJson(join(sandbox.directory, "evaluation.json"), {
				version: 1,
				set: { kind: "deepswe", size: 1, commit: set.commit },
				arm: armList.map((arm) =>
					keyedArmOf(arm, { sandbox, nameList: [task.id] }),
				),
				model: [sonnet],
				repetition: 1,
			}),
			client: clientFileOf(sandbox),
			directory: join(sandbox.directory, "evals"),
			optionList: ["--root", set.root, "--image-file", set.imageFile],
		});
		assert.equal(run.status, 0, run.stderr);
		const [
			nothingSlot = "",
			failedSlot = "",
			publishedSlot = "",
			noRewardSlot = "",
		] = slotListOf({ run: directory, scenario: task.id });
		const nothing = gradeIn(nothingSlot);
		assert.equal(nothing.result, "unpublished");
		assert.equal(nothing.unpublished_change, undefined);
		assert.equal(existsSync(bundlePathOf(nothingSlot, nothing)), false);
		const failed = gradeIn(failedSlot);
		assert.equal(failed.result, "unpublished");
		assert.equal(failed.unpublished_change?.result, "failed");
		assert.deepEqual(
			failed.unpublished_change?.fail_to_pass,
			resultMapOf(
				failToPass.map((name) => `[f2p] ${name}`),
				"failed",
			),
		);
		assert.equal(
			failed.unpublished_change?.commit,
			bundleHeadOf(bundlePathOf(failedSlot, failed)),
		);
		const published = gradeIn(publishedSlot);
		assert.equal(published.result, "passed");
		assert.equal(published.unpublished_change, undefined);
		assert.equal(existsSync(bundlePathOf(publishedSlot, published)), false);
		const noReward = gradeIn(noRewardSlot);
		assert.equal(noReward.result, "unpublished");
		assert.equal(noReward.unpublished_change?.result, "error");
		assert.equal(
			noReward.unpublished_change?.error,
			"error.grade.reward.missing",
		);
		assert.equal(
			noReward.unpublished_change?.commit,
			bundleHeadOf(bundlePathOf(noRewardSlot, noReward)),
		);
		assert.equal(noReward.unpublished_change?.fail_to_pass, undefined);
		const reported = await runReport([directory]);
		assert.equal(reported.status, 0, reported.stderr);
		const report = reportIn(directory);
		assert.deepEqual(
			["key-a", "key-b", "key-c"].map(
				(arm) => variantIn(report, { arm, model: sonnet }).cell,
			),
			[
				{ aligned: 0, weak: 0, strict: 0, missed: 0, unverified: 1 },
				{ aligned: 0, weak: 0, strict: 0, missed: 1, unverified: 0 },
				{ aligned: 1, weak: 0, strict: 0, missed: 0, unverified: 0 },
			],
		);
		const counted = variantIn(report, { arm: "key-d", model: sonnet });
		assert.equal(counted.cell, undefined);
		assert.equal(counted.count.unpublished, 1);
		assert.equal(counted.pass_rate, 0);
		assert.deepEqual(counted.reason, { "error.grade.reward.missing": 1 });
	});
});
