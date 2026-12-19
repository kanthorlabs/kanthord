import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";
import { z } from "zod";
import { repository } from "./support/agent.ts";
import {
	type BaselineReportDraft,
	type CheckLine,
	calibrationLineOf,
	checkLineListOf,
	digestOf,
	FakeSite,
	opus,
	type PublishedFile,
	pinCommit,
	publishedOpus,
	publishedSonnet,
	type RateRange,
	readJson,
	recordArm,
	runCalibrate,
	runGate,
	runNameOf,
	runPublished,
	sonnet,
	sourceArm,
	type TaskCount,
	taskListOf,
	trialPath,
	trialRowOf,
	type VariantDraft,
	writeJson,
	writeReport,
} from "./support/baseline.ts";
import { errorLineOf } from "./support/evaluation.ts";
import { PlainDirectory } from "./support/scenario.ts";

interface BaselineDraft {
	a: VariantDraft[];
	b: VariantDraft[];
	c: VariantDraft[];
	d: VariantDraft[];
	bKind?: "deepswe" | "directory";
}

interface GateCase {
	name: string;
	draft: BaselineDraft;
	status: number;
	word: Record<string, string>;
	value?: Record<string, number>;
}

interface CalibrationCase {
	name: string;
	model: string;
	arm: string;
	taskList: TaskCount[];
	range: RateRange;
	status: number;
	word?: string;
	error?: string;
	published?: number;
}

const taskSize = 20;
const executionCount = 5;

const countOf = (passed: number, leftOut = 0): TaskCount => ({
	name: "",
	passed,
	failed: executionCount - passed - leftOut,
	leftOut,
});

const withLeftOut = (taskList: TaskCount[], count: number): TaskCount[] =>
	taskList.map((task, position) =>
		position < count
			? { ...task, failed: task.failed - 1, leftOut: (task.leftOut ?? 0) + 1 }
			: task,
	);

const halfList = (): TaskCount[] =>
	taskListOf(countOf(0), taskSize).map((task, position) =>
		position % 2 === 0 ? { ...task, passed: 5, failed: 0 } : task,
	);

const opusRecordList = (passed: number): TaskCount[] =>
	taskListOf(countOf(0), taskSize).map((task, position) => {
		const taskPassed = Math.min(
			Math.max(passed - position * executionCount, 0),
			executionCount,
		);
		return { ...task, passed: taskPassed, failed: executionCount - taskPassed };
	});

const changedTask = (task: TaskCount, position: number): TaskCount =>
	position === 1
		? { ...task, passed: 5, failed: 0, record: digestOf("e") }
		: task;

const assertValue = (lineList: CheckLine[], item: GateCase): void => {
	for (const [check, value] of Object.entries(item.value ?? {})) {
		assert.equal(
			lineList.find((line) => line.check === check)?.value,
			value,
			`${item.name}: ${check}`,
		);
	}
};

const imageFileOf = (directory: string, taskList: string[]): string =>
	writeJson(join(directory, `image-${taskList.length}.json`), {
		version: 1,
		commit: pinCommit,
		image: Object.fromEntries(taskList.map((task) => [task, digestOf("d")])),
	});

const goodDraft = (): BaselineDraft => ({
	a: [
		{
			arm: sourceArm,
			model: opus,
			taskList: withLeftOut(taskListOf(countOf(3), taskSize), 1),
		},
	],
	b: [{ arm: recordArm, model: opus, taskList: opusRecordList(60) }],
	c: [
		{ arm: sourceArm, model: sonnet, taskList: halfList() },
		{ arm: recordArm, model: sonnet, taskList: halfList() },
	],
	d: [{ arm: recordArm, model: sonnet, taskList: halfList() }],
});

const writeBaseline = (directory: string, draft: BaselineDraft): string[] =>
	(["a", "b", "c", "d"] as const).map((key, position) => {
		const report: BaselineReportDraft = {
			run: runNameOf(position + 1),
			kind: key === "b" ? (draft.bKind ?? "deepswe") : "deepswe",
			variantList: draft[key],
		};
		return writeReport(directory, report);
	});

const ImageFile = z.looseObject({
	commit: z.string(),
	image: z.record(z.string(), z.string()),
});

const Check = z.strictObject({
	word: z.literal(["passed", "failed", "inside", "outside"]),
	value: z.number().optional(),
	low: z.number().optional(),
	high: z.number().optional(),
});

const Gate = z.strictObject({
	version: z.literal(1),
	run: z.array(z.string()).length(4),
	same: Check,
	left_out: Check,
	anchor: Check,
	passed: z.boolean(),
});

const PublishedTrial = z
	.strictObject({ trial: z.int().min(0), passed: z.int().min(0) })
	.refine((value) => value.passed <= value.trial);

const Published = z.strictObject({
	version: z.literal(1),
	commit: z.string().length(40),
	release: z.literal("v1.1"),
	level: z.literal("high"),
	scenario: z.record(
		z.string(),
		z.strictObject({
			[publishedOpus]: PublishedTrial,
			[publishedSonnet]: PublishedTrial,
		}),
	),
});

const publishedOf = (
	countByTask: Record<string, [number, number, number, number]>,
): PublishedFile => ({
	version: 1,
	commit: pinCommit,
	release: "v1.1",
	level: "high",
	scenario: Object.fromEntries(
		Object.entries(countByTask).map(([task, count]) => [
			task,
			{
				[publishedOpus]: { trial: count[0], passed: count[1] },
				[publishedSonnet]: { trial: count[2], passed: count[3] },
			},
		]),
	),
});

describe("evals: the gate and the calibration of the baseline", () => {
	test("happy case: four report files that pass the gate give three lines, a gate.json that passes, and the same file twice", async () => {
		using place = new PlainDirectory();
		const fileList = writeBaseline(place.path, goodDraft());
		const gateFile = join(place.path, "gate.json");

		const run = await runGate([...fileList, "--file", gateFile]);

		assert.equal(run.status, 0, run.stderr);
		assert.deepEqual(checkLineListOf(run), [
			{ check: "same", word: "passed", value: 0, low: 0, high: 0 },
			{ check: "left_out", word: "passed", value: 0.002 },
			{ check: "anchor", word: "inside", value: 0.6 },
		]);
		const gate = Gate.parse(readJson(gateFile));
		assert.deepEqual(gate, {
			version: 1,
			run: [1, 2, 3, 4].map(runNameOf),
			same: { word: "passed", value: 0, low: 0, high: 0 },
			left_out: { word: "passed", value: 0.002 },
			anchor: { word: "inside", value: 0.6 },
			passed: true,
		});
		const firstText = readFileSync(gateFile, "utf8");
		const again = await runGate([...fileList, "--file", gateFile]);
		assert.equal(again.status, 0, again.stderr);
		assert.equal(readFileSync(gateFile, "utf8"), firstText);
	});

	test("edge case: a gain of the same evaluation, two of 100 left out, an anchor outside on a deepswe set or on a directory set, a changed record, and a report with no variant of the check each give their word", async () => {
		const good = goodDraft();
		const caseList: GateCase[] = [
			{
				name: "a gain between C and D",
				draft: {
					...good,
					d: [
						{
							arm: recordArm,
							model: sonnet,
							taskList: taskListOf(countOf(5), taskSize),
						},
					],
				},
				status: 1,
				word: { same: "failed", left_out: "passed", anchor: "inside" },
			},
			{
				name: "two of 100 left out",
				draft: {
					...good,
					a: [
						{
							arm: sourceArm,
							model: opus,
							taskList: withLeftOut(taskListOf(countOf(3), taskSize), 10),
						},
					],
				},
				status: 1,
				word: { same: "passed", left_out: "failed", anchor: "inside" },
				value: { left_out: 0.02 },
			},
			{
				name: "an anchor outside on a deepswe set",
				draft: {
					...good,
					b: [{ arm: recordArm, model: opus, taskList: opusRecordList(85) }],
				},
				status: 0,
				word: { same: "passed", left_out: "passed", anchor: "outside" },
				value: { anchor: 0.85 },
			},
			{
				name: "an anchor outside on a directory set",
				draft: {
					...good,
					bKind: "directory",
					b: [{ arm: recordArm, model: opus, taskList: opusRecordList(85) }],
				},
				status: 1,
				word: { same: "passed", left_out: "passed", anchor: "failed" },
			},
			{
				name: "a changed record in D",
				draft: {
					...good,
					d: [
						{
							arm: recordArm,
							model: sonnet,
							taskList: halfList().map(changedTask),
						},
					],
				},
				status: 0,
				word: { same: "passed", left_out: "passed", anchor: "inside" },
				value: { same: 0 },
			},
		];
		for (const item of caseList) {
			using place = new PlainDirectory();
			const fileList = writeBaseline(place.path, item.draft);
			const gateFile = join(place.path, "gate.json");
			const run = await runGate([...fileList, "--file", gateFile]);
			assert.equal(run.status, item.status, `${item.name}: ${run.stderr}`);
			const lineList = checkLineListOf(run);
			assert.deepEqual(
				Object.fromEntries(lineList.map((line) => [line.check, line.word])),
				item.word,
				item.name,
			);
			const gate = Gate.parse(readJson(gateFile));
			assert.equal(gate.passed, item.status === 0, item.name);
			assertValue(lineList, item);
		}

		using place = new PlainDirectory();
		const fileList = writeBaseline(place.path, {
			...good,
			d: [{ arm: sourceArm, model: sonnet, taskList: halfList() }],
		});
		const gateFile = join(place.path, "gate.json");
		const missing = await runGate([...fileList, "--file", gateFile]);
		assert.equal(missing.status, 1);
		assert.equal(
			errorLineOf(missing),
			`error.gate.variant.missing {"run":"${runNameOf(4)}","arm":"${recordArm}","model":"${sonnet}"}`,
		);
		assert.equal(existsSync(gateFile), false);
	});

	test("edge case: the calibration is low under the published pass rate and not low inside it, a refused task counts on neither side, and a task with no published trial ends with an error", async () => {
		using place = new PlainDirectory();
		const publishedFile = writeJson(
			join(place.path, "published.json"),
			publishedOf({
				"task-01": [4, 2, 4, 1],
				"task-02": [4, 2, 4, 1],
				"task-03": [4, 2, 4, 1],
				"task-04": [4, 2, 4, 1],
				"task-05": [100, 0, 100, 0],
				"task-07": [0, 0, 4, 1],
			}),
		);
		const admitted = taskListOf(countOf(1), 4);
		const refused: TaskCount = {
			...countOf(0),
			name: "task-05",
			isRefused: true,
		};
		const caseList: CalibrationCase[] = [
			{
				name: "a range under the published pass rate",
				model: opus,
				arm: sourceArm,
				taskList: [...admitted, refused],
				range: { low: 0.1, high: 0.3 },
				status: 1,
				word: "low",
				published: 0.5,
			},
			{
				name: "a range that holds the published pass rate",
				model: sonnet,
				arm: sourceArm,
				taskList: [...admitted, refused],
				range: { low: 0.1, high: 0.3 },
				status: 0,
				word: "not_low",
				published: 0.25,
			},
			{
				name: "a task with no published row",
				model: opus,
				arm: sourceArm,
				taskList: [...admitted, { ...countOf(1), name: "task-06" }],
				range: { low: 0.1, high: 0.3 },
				status: 1,
				error: 'error.calibration.published.missing {"scenario":"task-06"}',
			},
			{
				name: "a task with no published trial of the nearest model",
				model: opus,
				arm: sourceArm,
				taskList: [...admitted, { ...countOf(1), name: "task-07" }],
				range: { low: 0.1, high: 0.3 },
				status: 1,
				error: 'error.calibration.published.missing {"scenario":"task-07"}',
			},
		];
		for (const [position, item] of caseList.entries()) {
			const file = writeReport(place.path, {
				run: runNameOf(position + 1),
				kind: "deepswe",
				variantList: [
					{
						arm: item.arm,
						model: item.model,
						taskList: item.taskList,
						range: item.range,
					},
				],
			});
			const run = await runCalibrate([
				file,
				"--arm",
				item.arm,
				"--model",
				item.model,
				"--published-file",
				publishedFile,
			]);
			assert.equal(run.status, item.status, `${item.name}: ${run.stderr}`);
			if (item.error !== undefined) {
				assert.equal(errorLineOf(run), item.error, item.name);
				continue;
			}
			assert.deepEqual(
				calibrationLineOf(run),
				{
					word: item.word,
					model: item.model === opus ? publishedOpus : publishedSonnet,
					scenario: 4,
					pass_rate_high: item.range.high,
					published: item.published,
					trial: 16,
					passed: item.model === opus ? 8 : 4,
				},
				item.name,
			);
		}
	});

	test("edge case: the committed published file passes its contract, holds each task of the image file, and is read by the calibration", async () => {
		const imageFile = ImageFile.parse(
			readJson(join(repository, "evals", "src", "deepswe-image.json")),
		);
		const published = Published.parse(
			readJson(join(repository, "evals", "src", "deepswe-published.json")),
		);
		assert.equal(published.commit, imageFile.commit);
		assert.deepEqual(
			Object.keys(published.scenario).sort(),
			Object.keys(imageFile.image).sort(),
		);
		using place = new PlainDirectory();
		const file = writeReport(place.path, {
			run: runNameOf(1),
			kind: "deepswe",
			variantList: [
				{
					arm: sourceArm,
					model: opus,
					taskList: Object.keys(imageFile.image).map((name) => ({
						...countOf(1),
						name,
					})),
				},
			],
		});
		const run = await runCalibrate([file, "--arm", sourceArm, "--model", opus]);
		const line = calibrationLineOf(run);
		assert.equal(run.status, line.word === "low" ? 1 : 0, run.stderr);
		assert.equal(line.scenario, Object.keys(imageFile.image).length);
		assert.ok(line.trial > 0);
	});

	test("edge case: the published file counts the trials of the two models at high that DeepSWE counts, and a task or a site that is not there leaves the file as it was", async () => {
		using place = new PlainDirectory();
		await using site = new FakeSite();
		const address = await site.listen();
		site.serve(trialPath, {
			scope: "every trial",
			n_trials: 9,
			rows: [
				trialRowOf("task-a", { passed: true }),
				trialRowOf("task-a", { passed: false }),
				trialRowOf("task-a", { passed: true, included_in_score: false }),
				trialRowOf("task-a", { passed: true, reasoning_effort: "max" }),
				trialRowOf("task-a", { passed: true, reasoning_effort: null }),
				trialRowOf("task-a", { passed: true, model: "claude-opus-4-7" }),
				trialRowOf("task-a", { passed: true, model: publishedSonnet }),
				trialRowOf("task-b", { passed: true, model: "gpt-5-4" }),
				trialRowOf("task-x", { passed: true }),
			],
		});
		const file = join(place.path, "published.json");
		const twoTask = imageFileOf(place.path, ["task-a", "task-b"]);
		const optionList = [
			"--commit",
			pinCommit,
			"--site",
			address,
			"--file",
			file,
		];

		const run = await runPublished([...optionList, "--image-file", twoTask]);

		assert.equal(run.status, 0, run.stderr);
		assert.deepEqual(readJson(file), {
			version: 1,
			commit: pinCommit,
			release: "v1.1",
			level: "high",
			scenario: {
				"task-a": {
					[publishedOpus]: { trial: 2, passed: 1 },
					[publishedSonnet]: { trial: 1, passed: 1 },
				},
				"task-b": {
					[publishedOpus]: { trial: 0, passed: 0 },
					[publishedSonnet]: { trial: 0, passed: 0 },
				},
			},
		});
		assert.deepEqual(site.requestList, [trialPath]);
		const firstText = readFileSync(file, "utf8");

		const unlisted = await runPublished([
			...optionList,
			"--image-file",
			imageFileOf(place.path, ["task-a", "task-b", "task-c"]),
		]);
		assert.equal(unlisted.status, 1);
		assert.equal(
			errorLineOf(unlisted),
			'error.calibration.published.unavailable {"scenario":"task-c"}',
		);
		assert.equal(readFileSync(file, "utf8"), firstText);

		for (const body of ["no json", { rows: [{ task_name: "task-a" }] }]) {
			site.serve(trialPath, body);
			const broken = await runPublished([
				...optionList,
				"--image-file",
				twoTask,
			]);
			assert.equal(broken.status, 1);
			assert.equal(
				errorLineOf(broken),
				`error.calibration.published.unavailable {"address":"${address}${trialPath}","reason":"malformed"}`,
			);
			assert.equal(readFileSync(file, "utf8"), firstText);
		}
		site.serve("/nothing", {});
		const absent = await runPublished([...optionList, "--image-file", twoTask]);
		assert.equal(absent.status, 1);
		assert.equal(
			errorLineOf(absent),
			`error.calibration.published.unavailable {"address":"${address}${trialPath}","reason":"status_404"}`,
		);
		assert.equal(readFileSync(file, "utf8"), firstText);
	});
});
