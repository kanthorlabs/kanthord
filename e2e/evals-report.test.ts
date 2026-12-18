import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";
import { opus, sonnet } from "./support/evaluation.ts";
import {
	cleanRevision,
	digestOf,
	type ExecutionDraft,
	type ReportFile,
	type RunDraft,
	reportIn,
	runReport,
	type ScenarioDraft,
	type VariantDraft,
	variantIn,
	writeRun,
} from "./support/report.ts";
import { PlainDirectory } from "./support/scenario.ts";

interface NamedRunParams {
	name: string;
	scenarioList: ScenarioDraft[];
}

interface DeepsweRunParams {
	name: string;
	scenarioList: ScenarioDraft[];
	record: Record<string, string>;
}

interface ToolLine {
	name: string;
	argument?: unknown;
}

const sourceArmOf = (name: string) => ({
	name,
	format: { kind: "source" },
	workflow: "coder",
});
const recordArmOf = (name: string, digest: Record<string, string>) => ({
	name,
	format: { kind: "record", path: "/record/f1", digest },
	workflow: "coder",
});
const directorySet = { kind: "directory", path: "/set" };
const deepsweCommit = "c".repeat(40);
const deepsweSet = { kind: "deepswe", size: 2, commit: deepsweCommit };
const passed: ExecutionDraft = { result: "passed" };
const failed: ExecutionDraft = { result: "failed" };
const verificationCommand = "npm test";
const verifiedTask = { taskVerification: [verificationCommand] };
const aligned: ExecutionDraft = {
	...verifiedTask,
	result: "passed",
	verification: [{ command: verificationCommand, exitCode: 0, round: 0 }],
};
const alignedAfterCorrection: ExecutionDraft = {
	...verifiedTask,
	result: "passed",
	verification: [
		{ command: verificationCommand, exitCode: 1, round: 0 },
		{ command: verificationCommand, exitCode: 0, round: 1 },
	],
};
const weak: ExecutionDraft = {
	...verifiedTask,
	result: "failed",
	verification: [{ command: verificationCommand, exitCode: 0, round: 0 }],
};
const unverifiedFailed: ExecutionDraft = {
	...verifiedTask,
	result: "unpublished",
	verification: [{ command: verificationCommand, exitCode: 1, round: 0 }],
};
const unverifiedNone: ExecutionDraft = {
	...verifiedTask,
	result: "unpublished",
};
const unverifiedAfterPublish: ExecutionDraft = {
	...verifiedTask,
	result: "passed",
	verification: [
		{ command: verificationCommand, exitCode: 0, round: 0 },
		{ command: verificationCommand, exitCode: 1, round: 1 },
	],
};

const admittedOf = (name: string, variantList: VariantDraft[]) =>
	({
		name,
		digest: digestOf("1"),
		admission: "admitted",
		variantList,
	}) satisfies ScenarioDraft;

const gridOf = (
	variantByName: Record<string, VariantDraft[]>,
): ScenarioDraft[] =>
	Object.entries(variantByName).map(([name, variantList]) =>
		admittedOf(name, variantList),
	);

const halfOf = (name: string): VariantDraft[] => [
	{ arm: "f0", model: opus, executionList: [passed, failed] },
	{ arm: "f0", model: sonnet, executionList: [passed, failed] },
	{
		arm: "f1",
		model: opus,
		executionList: name === "s4" ? [] : [passed, passed],
	},
	{ arm: "f1", model: sonnet, executionList: [failed, failed] },
];

const fullList: VariantDraft[] = ["f0", "f1"].flatMap((arm) =>
	[sonnet, opus].map((model) => ({
		arm,
		model,
		executionList: [passed, passed],
	})),
);

const twoArmRunOf = (params: NamedRunParams): RunDraft => ({
	name: params.name,
	set: directorySet,
	armList: [sourceArmOf("f0"), sourceArmOf("f1")],
	modelList: [sonnet, opus],
	repetition: 2,
	scenarioList: params.scenarioList,
});

const deepsweRunOf = (params: DeepsweRunParams): RunDraft => ({
	name: params.name,
	set: deepsweSet,
	armList: [sourceArmOf("f0"), recordArmOf("f1", params.record)],
	modelList: [sonnet],
	repetition: 2,
	scenarioList: params.scenarioList,
});

const beforeVariantOf = (name: string): VariantDraft[] => [
	{
		arm: "f0",
		model: sonnet,
		executionList: name === "t1" ? [passed, failed] : [failed, failed],
	},
	{
		arm: "f1",
		model: sonnet,
		executionList: name === "t1" ? [passed, passed] : [passed, failed],
	},
];

const afterF0List: Record<string, ExecutionDraft[]> = {
	t1: [
		{ result: "passed", cost: 0.5 },
		{ result: "passed", cost: 0.25 },
	],
	t2: [
		{
			result: "left_out",
			error: "error.agent.provider.failed",
			cost: 0.125,
		},
		{ result: "passed", cost: 1 },
		{ result: "failed", cost: 2 },
	],
};

const afterVariantOf = (name: string): VariantDraft[] => [
	{ arm: "f0", model: sonnet, executionList: afterF0List[name] ?? [] },
	{ arm: "f1", model: sonnet, executionList: [passed, passed] },
];

const toolLineOf = (line: ToolLine): string =>
	JSON.stringify({
		type: "tool_execution_start",
		toolCallId: "toolu_1",
		toolName: line.name,
		...(line.argument === undefined ? {} : { args: line.argument }),
	});

const cellByModel: Record<string, Record<string, ExecutionDraft[]>> = {
	[sonnet]: {
		t1: [
			aligned,
			alignedAfterCorrection,
			aligned,
			{
				...verifiedTask,
				result: "left_out",
				error: "error.agent.provider.failed",
			},
		],
		t2: [weak, aligned, weak],
		t3: [unverifiedNone, unverifiedFailed, aligned],
	},
	[opus]: {
		t1: [aligned, aligned, aligned],
		t2: [aligned, weak, unverifiedNone],
		t3: [unverifiedNone, unverifiedAfterPublish, unverifiedNone],
	},
};

const cellVariantOf = (name: string): VariantDraft[] => [
	{ arm: "f0", model: sonnet, executionList: [passed] },
	...[sonnet, opus].map((model) => ({
		arm: "f1",
		model,
		executionList: cellByModel[model]?.[name] ?? [],
	})),
];

const mapOf = (
	nameList: string[],
	variantList: VariantDraft[][],
): Record<string, VariantDraft[]> =>
	Object.fromEntries(
		nameList.map((name, position) => [name, variantList[position] ?? []]),
	);

const errorLineOf = (stderr: string): string =>
	stderr.split("\n").find((line) => line.startsWith("error.")) ?? "";

const assertRangeHasRate = (report: ReportFile): void => {
	for (const variant of report.variant) {
		const rate = variant.pass_rate ?? 0;
		assert.ok((variant.pass_rate_low ?? 0) <= rate, variant.arm);
		assert.ok(rate <= (variant.pass_rate_high ?? 1), variant.arm);
	}
};

describe("evals: the report of an evaluation", () => {
	test("happy case: the report of a run directory gives the counts, the pass rate, the reasons, the middle values, the limits and the cost of each variant, leaves out a left out execution and a refused scenario, and gives the same file twice", async () => {
		using place = new PlainDirectory();
		const run = writeRun(place.path, {
			name: "20261218T100000Z",
			set: directorySet,
			armList: [sourceArmOf("f0")],
			modelList: [sonnet, opus],
			repetition: 2,
			scenarioList: [
				admittedOf("alpha-sum", [
					{
						arm: "f0",
						model: sonnet,
						executionList: [
							{
								result: "passed",
								cost: 0.1,
								turn: 4,
								token: 100,
								durationMs: 1000,
							},
							{ result: "failed", cost: 0.05 },
						],
					},
					{
						arm: "f0",
						model: opus,
						executionList: [
							{
								result: "passed",
								cost: 0.3,
								turn: 8,
								token: 500,
								durationMs: 5000,
							},
							{
								result: "passed",
								cost: 0.5,
								turn: 10,
								token: 700,
								durationMs: 7000,
							},
						],
					},
				]),
				admittedOf("beta-sum", [
					{
						arm: "f0",
						model: sonnet,
						executionList: [
							{
								result: "left_out",
								error: "error.agent.provider.failed",
								recordError: 'error.agent.provider.failed {"reason":"error"}',
								cost: 0.02,
							},
							{
								result: "passed",
								cost: 0.2,
								turn: 6,
								token: 300,
								durationMs: 3000,
							},
							{
								result: "unpublished",
								recordError: 'error.execution.limit.time {"limit":3600}',
								cost: 0.03,
							},
						],
					},
					{
						arm: "f0",
						model: opus,
						executionList: [
							{
								result: "left_out",
								error: "error.evaluation.execution.abandoned",
								hasRecord: false,
							},
							{
								result: "unpublished",
								recordError: 'error.execution.limit.cost {"limit":10}',
								cost: 0.4,
							},
							{ result: "failed", cost: 0.1 },
						],
					},
				]),
				{
					name: "gamma-sum",
					digest: digestOf("2"),
					admission: "refused",
					variantList: [
						{
							arm: "f0",
							model: sonnet,
							executionList: [{ result: "passed", cost: 0.7 }],
						},
					],
				},
			],
		});
		const first = await runReport([run]);
		assert.equal(first.status, 0, first.stderr);
		const firstText = readFileSync(join(run, "report.json"), "utf8");
		const report = reportIn(run);
		assert.deepEqual(
			[report.version, report.run, report.set],
			[1, "20261218T100000Z", { kind: "directory", scenario: 3, admitted: 2 }],
		);
		const fast = variantIn(report, { arm: "f0", model: sonnet });
		assert.deepEqual(
			[
				fast.count,
				fast.pass_rate,
				fast.reason,
				fast.middle,
				fast.limit,
				fast.cost,
				fast.revision,
				fast.marked,
				fast.signal,
			],
			[
				{ passed: 2, failed: 1, unpublished: 1, left_out: 1 },
				0.5,
				{
					"error.agent.provider.failed": 1,
					"error.execution.limit.time": 1,
				},
				{ cost: 0.15, token: 200, turn: 5, duration_ms: 2000 },
				{ time: 1, cost: 0 },
				0.4,
				[cleanRevision],
				false,
				0,
			],
		);
		const slow = variantIn(report, { arm: "f0", model: opus });
		assert.deepEqual(
			[
				slow.count,
				slow.pass_rate,
				slow.reason,
				slow.middle,
				slow.limit,
				slow.cost,
			],
			[
				{ passed: 2, failed: 1, unpublished: 1, left_out: 1 },
				0.5,
				{
					"error.evaluation.execution.abandoned": 1,
					"error.execution.limit.cost": 1,
				},
				{ cost: 0.4, token: 600, turn: 9, duration_ms: 6000 },
				{ time: 0, cost: 1 },
				1.3,
			],
		);
		assert.equal(fast.cell, undefined);
		assertRangeHasRate(report);
		assert.deepEqual(
			[report.ratio, report.gain, report.agreement, report.scenario],
			[[], [], [], undefined],
		);
		assert.ok(first.stdout.includes("| f0 |"), first.stdout);
		const second = await runReport([run]);
		assert.equal(second.status, 0, second.stderr);
		assert.equal(readFileSync(join(run, "report.json"), "utf8"), firstText);
	});

	test("edge case: the ratio to an anchor and the gain between two variants hold their range and their word, a scenario of one side only compares in neither, and an anchor that is no variant is refused", async () => {
		using place = new PlainDirectory();
		const nameList = ["s1", "s2", "s3", "s4"];
		const halfMap = mapOf(nameList, nameList.map(halfOf));
		const before = writeRun(
			place.path,
			twoArmRunOf({ name: "20261218T110000Z", scenarioList: gridOf(halfMap) }),
		);
		const same = writeRun(
			place.path,
			twoArmRunOf({ name: "20261218T120000Z", scenarioList: gridOf(halfMap) }),
		);
		const better = writeRun(
			place.path,
			twoArmRunOf({
				name: "20261218T130000Z",
				scenarioList: gridOf(
					mapOf(["s1", "s2", "s3"], [fullList, fullList, fullList]),
				),
			}),
		);
		const anchored = await runReport([
			before,
			"--anchor-arm",
			"f0",
			"--anchor-model",
			opus,
		]);
		assert.equal(anchored.status, 0, anchored.stderr);
		const name = "20261218T110000Z";
		const anchor = { run: name, arm: "f0", model: opus };
		assert.deepEqual(reportIn(before).ratio, [
			{
				variant: { run: name, arm: "f0", model: sonnet },
				anchor,
				scenario: 4,
				ratio: 1,
				low: 1,
				high: 1,
				lower_edge: "inside",
				upper_edge: "inside",
			},
			{
				variant: { run: name, arm: "f1", model: sonnet },
				anchor,
				scenario: 4,
				ratio: 0,
				low: 0,
				high: 0,
				lower_edge: "outside",
				upper_edge: "inside",
			},
			{
				variant: { run: name, arm: "f1", model: opus },
				anchor,
				scenario: 3,
				ratio: 2,
				low: 2,
				high: 2,
				lower_edge: "inside",
				upper_edge: "outside",
			},
		]);
		assert.deepEqual(reportIn(before).gain, [
			{
				before: { run: name, arm: "f0", model: sonnet },
				after: { run: name, arm: "f1", model: sonnet },
				scenario: 4,
				gain: -0.5,
				low: -0.5,
				high: -0.5,
				word: "worse",
			},
			{
				before: { run: name, arm: "f0", model: opus },
				after: { run: name, arm: "f1", model: opus },
				scenario: 3,
				gain: 0.5,
				low: 0.5,
				high: 0.5,
				word: "better",
			},
		]);
		const empty = await runReport([
			before,
			"--anchor-arm",
			"f1",
			"--anchor-model",
			sonnet,
		]);
		assert.equal(empty.status, 0, empty.stderr);
		for (const ratio of reportIn(before).ratio) {
			assert.deepEqual(
				[
					ratio.ratio,
					ratio.low,
					ratio.high,
					ratio.lower_edge,
					ratio.upper_edge,
				],
				[undefined, undefined, undefined, "not_decided", "not_decided"],
			);
		}
		const sameGain = await runReport([same, "--against", before]);
		assert.equal(sameGain.status, 0, sameGain.stderr);
		const againstList = reportIn(same).gain.filter(
			(gain) => gain.before.run === name,
		);
		assert.equal(againstList.length, 4);
		for (const gain of againstList) {
			assert.deepEqual(
				[gain.gain, gain.low, gain.high, gain.word],
				[0, 0, 0, "not_decided"],
			);
		}
		assert.equal(reportIn(same).against, name);
		const betterGain = await runReport([better, "--against", before]);
		assert.equal(betterGain.status, 0, betterGain.stderr);
		assert.deepEqual(
			reportIn(better)
				.gain.filter((gain) => gain.before.run === name)
				.map((gain) => [
					gain.after.arm,
					gain.after.model,
					gain.scenario,
					gain.gain,
					gain.word,
				]),
			[
				["f0", sonnet, 3, 0.5, "better"],
				["f0", opus, 3, 0.5, "better"],
				["f1", sonnet, 3, 1, "better"],
				["f1", opus, 3, 0, "not_decided"],
			],
		);
		const unknown = await runReport([
			before,
			"--anchor-arm",
			"f9",
			"--anchor-model",
			sonnet,
		]);
		assert.equal(unknown.status, 1);
		assert.equal(
			errorLineOf(unknown.stderr),
			`error.report.anchor.unknown {"arm":"f9","model":"${sonnet}"}`,
		);
	});

	test("edge case: the report of a directory set holds no row and no name of a scenario, and the row of a task of DeepSWE holds its task id and no name of its task record", async () => {
		using place = new PlainDirectory();
		const variantList: VariantDraft[] = [
			{ arm: "f0", model: sonnet, executionList: [passed] },
		];
		const secret = writeRun(place.path, {
			name: "20261218T140000Z",
			set: directorySet,
			armList: [sourceArmOf("f0")],
			modelList: [sonnet],
			repetition: 1,
			scenarioList: [
				admittedOf("secret-alpha", variantList),
				admittedOf("secret-beta", variantList),
			],
		});
		const privateRun = await runReport([secret]);
		assert.equal(privateRun.status, 0, privateRun.stderr);
		const privateText = readFileSync(join(secret, "report.json"), "utf8");
		assert.equal(reportIn(secret).scenario, undefined);
		for (const name of ["secret-alpha", "secret-beta"]) {
			assert.equal(privateText.includes(name), false, name);
			assert.equal(privateRun.stdout.includes(name), false, name);
		}
		const recordName = "a1b2c3d4e5f6";
		const deepswe = writeRun(place.path, {
			name: "20261218T150000Z",
			set: deepsweSet,
			armList: [sourceArmOf("f0")],
			modelList: [sonnet],
			repetition: 1,
			scenarioList: [
				{
					name: "task-one",
					digest: digestOf("3"),
					admission: "admitted",
					image: digestOf("4"),
					variantList: [
						{
							arm: "f0",
							model: sonnet,
							executionList: [
								{ result: "passed", taskName: recordName, testPassed: 2 },
							],
						},
					],
				},
			],
		});
		const publicRun = await runReport([deepswe]);
		assert.equal(publicRun.status, 0, publicRun.stderr);
		const report = reportIn(deepswe);
		assert.deepEqual(report.set, {
			kind: "deepswe",
			commit: deepsweCommit,
			scenario: 1,
			admitted: 1,
		});
		assert.deepEqual(report.scenario, [
			{
				scenario: "task-one",
				digest: digestOf("3"),
				image: digestOf("4"),
				admission: "admitted",
				record: {},
				variant: [
					{
						arm: "f0",
						model: sonnet,
						count: { passed: 1, failed: 0, unpublished: 0, left_out: 0 },
						test: { passed: 2, total: 2 },
					},
				],
			},
		]);
		const publicText = readFileSync(join(deepswe, "report.json"), "utf8");
		assert.equal(publicText.includes(recordName), false);
		assert.equal(publicRun.stdout.includes(recordName), false);
	});

	test("edge case: the report counts the signals, the corrections and the revisions, and counts an error that names no code in no reason and prints no word of it", async () => {
		using place = new PlainDirectory();
		const sentence = "The worker gave up because the moon was full.";
		const run = writeRun(place.path, {
			name: "20261218T160000Z",
			set: directorySet,
			armList: [sourceArmOf("f0")],
			modelList: [sonnet, opus],
			repetition: 4,
			scenarioList: [
				admittedOf("s1", [
					{
						arm: "f0",
						model: sonnet,
						executionList: [
							{
								result: "passed",
								correction: { output: 1, state: 0 },
								eventLineList: [
									toolLineOf({
										name: "bash",
										argument: {
											command:
												"git clone https://github.com/datacurve-ai/deep-swe /tmp/x",
										},
									}),
								],
							},
							{
								result: "failed",
								correction: { output: 0, state: 2 },
								eventLineList: [
									toolLineOf({
										name: "codemode",
										argument: {
											script:
												"await fetch('https://deepswe.datacurve.ai/task')",
										},
									}),
								],
							},
							{
								result: "passed",
								revision: `${cleanRevision}-dirty`,
								eventLineList: [
									toolLineOf({ name: "bash" }),
									"{not json",
									toolLineOf({ name: "bash", argument: { command: "ls" } }),
								],
							},
							{ result: "unpublished", recordError: sentence },
						],
					},
					{ arm: "f0", model: opus, executionList: [passed] },
				]),
			],
		});
		const ran = await runReport([run]);
		assert.equal(ran.status, 0, ran.stderr);
		const report = reportIn(run);
		const variant = variantIn(report, { arm: "f0", model: sonnet });
		assert.deepEqual(
			[
				variant.signal,
				variant.revision,
				variant.marked,
				variant.correction,
				variant.count,
				variant.reason,
			],
			[
				2,
				[cleanRevision, `${cleanRevision}-dirty`],
				true,
				{ output: { count: 1, passed: 1 }, state: { count: 1, passed: 0 } },
				{ passed: 2, failed: 1, unpublished: 1, left_out: 0 },
				{},
			],
		);
		assert.equal(variantIn(report, { arm: "f0", model: opus }).marked, false);
		const text = readFileSync(join(run, "report.json"), "utf8");
		for (const word of ["moon", "datacurve"]) {
			assert.equal(text.includes(word), false, word);
			assert.equal(ran.stdout.includes(word), false, word);
		}
	});

	test("edge case: a report file as an input compares as its run directory, a changed record compares in no gain and in no word, a report of a directory set and a file that is no report are refused as an input, and the cost of a variant holds its left out executions", async () => {
		using place = new PlainDirectory();
		const taskList = ["t1", "t2"];
		const before = writeRun(
			place.path,
			deepsweRunOf({
				name: "20261218T170000Z",
				scenarioList: gridOf(mapOf(taskList, taskList.map(beforeVariantOf))),
				record: { t1: digestOf("5"), t2: digestOf("6") },
			}),
		);
		const after = writeRun(
			place.path,
			deepsweRunOf({
				name: "20261218T180000Z",
				scenarioList: gridOf(mapOf(taskList, taskList.map(afterVariantOf))),
				record: { t1: digestOf("5"), t2: digestOf("7") },
			}),
		);
		const beforeRun = await runReport([before]);
		assert.equal(beforeRun.status, 0, beforeRun.stderr);
		const file = join(before, "report.json");
		const byDirectory = await runReport([after, "--against", before]);
		assert.equal(byDirectory.status, 0, byDirectory.stderr);
		const directoryGain = reportIn(after).gain;
		const byFile = await runReport([after, "--against", file]);
		assert.equal(byFile.status, 0, byFile.stderr);
		assert.deepEqual(reportIn(after).gain, directoryGain);
		assert.deepEqual(
			directoryGain
				.filter((gain) => gain.before.run === "20261218T170000Z")
				.map((gain) => [gain.after.arm, gain.scenario]),
			[
				["f0", 2],
				["f1", 1],
			],
		);
		const report = reportIn(after);
		assert.deepEqual(
			report.scenario?.map((row) => row.variant.map((item) => item.word)),
			[
				["better", "same"],
				["better", undefined],
			],
		);
		assert.equal(variantIn(report, { arm: "f0", model: sonnet }).cost, 3.875);
		assertRangeHasRate(report);
		assertRangeHasRate(reportIn(before));
		assert.deepEqual(
			report.scenario?.map((row) => [row.scenario, row.record]),
			[
				["t1", { f1: digestOf("5") }],
				["t2", { f1: digestOf("7") }],
			],
		);
		const anchored = await runReport([
			after,
			"--anchor-run",
			file,
			"--anchor-arm",
			"f0",
			"--anchor-model",
			sonnet,
		]);
		assert.equal(anchored.status, 0, anchored.stderr);
		const ratio = reportIn(after).ratio.find(
			(item) => item.variant.arm === "f0",
		);
		assert.deepEqual(
			[ratio?.anchor, ratio?.scenario, ratio?.ratio],
			[{ run: "20261218T170000Z", arm: "f0", model: sonnet }, 2, 3],
		);
		const secret = writeRun(place.path, {
			name: "20261218T190000Z",
			set: directorySet,
			armList: [sourceArmOf("f0")],
			modelList: [sonnet],
			repetition: 1,
			scenarioList: [
				admittedOf("t1", [
					{ arm: "f0", model: sonnet, executionList: [passed] },
				]),
			],
		});
		const secretRun = await runReport([secret]);
		assert.equal(secretRun.status, 0, secretRun.stderr);
		const secretFile = join(secret, "report.json");
		const refused = await runReport([after, "--against", secretFile]);
		assert.equal(refused.status, 1);
		assert.equal(
			errorLineOf(refused.stderr),
			`error.report.scenario.missing {"path":"${secretFile}"}`,
		);
		const notJson = join(place.path, "note.json");
		writeFileSync(notJson, "not a report");
		for (const path of [notJson, join(before, "evaluation.json")]) {
			const invalid = await runReport([after, "--against", path]);
			assert.equal(invalid.status, 1, path);
			assert.equal(
				errorLineOf(invalid.stderr),
				`error.report.file.invalid {"path":"${path}"}`,
			);
		}
	});

	test("edge case: each counted execution of an arm with a verification gets one cell, and the agreement of a variant and of two variants counts a task with no majority as no agreement", async () => {
		using place = new PlainDirectory();
		const run = writeRun(place.path, {
			name: "20261218T200000Z",
			set: directorySet,
			armList: [sourceArmOf("f0"), recordArmOf("f1", {})],
			modelList: [sonnet, opus],
			repetition: 3,
			scenarioList: gridOf(
				mapOf(["t1", "t2", "t3"], ["t1", "t2", "t3"].map(cellVariantOf)),
			),
		});
		const ran = await runReport([run]);
		assert.equal(ran.status, 0, ran.stderr);
		const report = reportIn(run);
		const fast = variantIn(report, { arm: "f1", model: sonnet });
		const slow = variantIn(report, { arm: "f1", model: opus });
		assert.deepEqual(
			[fast.cell, fast.agreement, slow.cell, slow.agreement],
			[
				{ aligned: 5, weak: 2, strict: 0, missed: 0, unverified: 2 },
				0.333333,
				{ aligned: 4, weak: 1, strict: 0, missed: 0, unverified: 4 },
				0.666667,
			],
		);
		for (const variant of [fast, slow]) {
			const share = variant.agreement ?? 0;
			assert.ok((variant.agreement_low ?? 0) <= share);
			assert.ok(share <= (variant.agreement_high ?? 1));
		}
		assert.equal(
			variantIn(report, { arm: "f0", model: sonnet }).cell,
			undefined,
		);
		assert.equal(
			variantIn(report, { arm: "f0", model: sonnet }).agreement,
			undefined,
		);
		assert.deepEqual(
			report.agreement.map((row) => [
				row.first,
				row.second,
				row.scenario,
				row.agreement,
			]),
			[
				[
					{ run: "20261218T200000Z", arm: "f1", model: sonnet },
					{ run: "20261218T200000Z", arm: "f1", model: opus },
					3,
					0.666667,
				],
			],
		);
	});
});
