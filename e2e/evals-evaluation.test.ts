import assert from "node:assert/strict";
import {
	appendFileSync,
	existsSync,
	readdirSync,
	readFileSync,
	rmSync,
	statSync,
	writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import {
	buildImage,
	endOf,
	holdCommandOf,
	podman,
	releasePathOf,
	uniqueId,
} from "./support/agent.ts";
import { bashStepOf, recordListOf } from "./support/client.ts";
import { userTextListOf } from "./support/client-run.ts";
import {
	agentContainerCountOf,
	clientFileOf,
	errorLineOf,
	executionStepList,
	gradeIn,
	holdMarker,
	makeDeepsweSet,
	makeRecord,
	makeSet,
	modelOfRequestList,
	opus,
	overloadRunList,
	recordRequirement,
	releaseHold,
	removeScenarioImage,
	resumeEvaluation,
	runDirectoryIn,
	runEvaluation,
	scenarioImageListOf,
	slotDirectoryOf,
	sonnet,
	startEvaluation,
	waitForHold,
	writeJson,
} from "./support/evaluation.ts";
import { type HarborTask, harborTaskOf } from "./support/harbor.ts";
import {
	type HeldSandbox,
	keepFailedSandbox,
	type Step,
	sandboxOf,
} from "./support/sandbox.ts";
import { PlainDirectory, remoteGit } from "./support/scenario.ts";
import { requestListOf } from "./support/transcript.ts";

interface Fixture {
	sandbox: HeldSandbox;
	nameList: string[];
	set: string;
	file: string;
	client: string;
	directory: string;
}

interface FixtureParams {
	script: Step[] | Record<string, Step[]>;
	count: number;
}

interface RefusalCase {
	name: string;
	value: Record<string, unknown>;
	code: string;
}

const madeNameList: string[] = [];
const keyList = ["key-a", "key-b", "key-c"];
const resumeKeyList = ["key-a", "key-b", "key-c", "key-d"];
const sentenceError = "The worker stopped, and no code names the reason.";
const sourceArm = { name: "f0", format: { kind: "source" }, workflow: "coder" };
const sourceRequirement =
	"`sumAll` of `src/sum-all.ts` adds each number of a list, and refuses a text.";
const usageStepOf = (step: Step): Step => ({
	...step,
	usage: { input: 25_000, output: 0 },
});

const fixtureOf = async (params: FixtureParams): Promise<Fixture> => {
	const sandbox = await sandboxOf(params.script);
	const id = uniqueId();
	const nameList = Array.from(
		{ length: params.count },
		(_, position) => `${String.fromCharCode(97 + position)}-${id}`,
	);
	madeNameList.push(...nameList);
	return {
		sandbox,
		nameList,
		set: makeSet(sandbox.directory, nameList),
		file: join(sandbox.directory, "evaluation.json"),
		client: clientFileOf(sandbox),
		directory: join(sandbox.directory, "evals"),
	};
};

const evaluationOf = (
	fixture: Fixture,
	value: Record<string, unknown>,
): Record<string, unknown> => ({
	version: 1,
	set: { kind: "directory", path: fixture.set },
	arm: [sourceArm],
	model: [sonnet],
	repetition: 1,
	...value,
});

const runOf = (fixture: Fixture, value: Record<string, unknown>) =>
	runEvaluation({
		file: writeJson(fixture.file, evaluationOf(fixture, value)),
		client: fixture.client,
		directory: fixture.directory,
	});

interface KeyedArmParams {
	key: string;
	nameList: string[];
}

const keyedArmOf = (fixture: Fixture, params: KeyedArmParams) => ({
	name: params.key,
	format: {
		kind: "record",
		path: makeRecord(join(fixture.sandbox.directory, params.key), {
			nameList: params.nameList,
			requirement: `${recordRequirement} ${params.key}`,
			worker: "coder",
		}),
	},
	workflow: "coder",
});

interface SonnetSlot {
	run: string;
	scenario: string;
	arm: string;
	number: number;
}

const sonnetSlotOf = (slot: SonnetSlot): string =>
	slotDirectoryOf(slot.run, { ...slot, model: sonnet });

const branchListIn = (remote: string): string[] =>
	remoteGit(remote, ["for-each-ref", "--format=%(refname:short)", "refs/heads"])
		.split("\n")
		.filter((branch) => branch !== "" && branch !== "main");

const recordPathListIn = (root: string): string[] =>
	readdirSync(root, { recursive: true, encoding: "utf8" })
		.filter(
			(path) =>
				path.includes("/execution/execution_") && path.endsWith("/record.md"),
		)
		.map((path) => join(root, path));

const scenarioListIn = (directory: string): string[] =>
	readdirSync(directory, { withFileTypes: true })
		.filter((entry) => entry.isDirectory())
		.map((entry) => entry.name);

const removeDeepsweImage = async (taskList: HarborTask[]): Promise<void> => {
	await podman([
		"rmi",
		"--force",
		"--ignore",
		...taskList.flatMap((task) => [
			task.image,
			...["agent", "verifier", "tests"].map(
				(kind) => `kanthord-scenario-${task.id}-${kind}`,
			),
		]),
	]);
};

const firstPromptList = (sandbox: HeldSandbox): string[] =>
	requestListOf(sandbox)
		.filter((request) => request.messageList.length === 1)
		.map((request) => userTextListOf(request)[0] ?? "");

describe("evals: an evaluation of a scenario set", () => {
	before(buildImage);
	after(() => removeScenarioImage(madeNameList));
	keepFailedSandbox();

	test("happy case: an evaluation of two scenarios, two arms, two models and two repetitions grades each execution in its own directory, and removes the images of each scenario", async () => {
		const fixture = await fixtureOf({
			script: Array.from({ length: 16 }, () => executionStepList).flat(),
			count: 2,
		});
		await using _sandbox = fixture.sandbox;
		const record = makeRecord(fixture.sandbox.directory, {
			nameList: fixture.nameList,
			requirement: recordRequirement,
			worker: "coder",
		});
		const armList = [
			sourceArm,
			{
				name: "f1",
				format: { kind: "record", path: record },
				workflow: "coder",
			},
		];
		const { run, directory } = await runOf(fixture, {
			arm: armList,
			model: [sonnet, opus],
			repetition: 2,
		});
		assert.equal(run.status, 0, run.stderr);
		const stored = JSON.parse(
			readFileSync(join(directory, "evaluation.json"), "utf8"),
		);
		assert.deepEqual([stored.cost_limit_usd, stored.concurrency], [999, 1]);
		assert.match(
			stored.arm[1].format.digest[fixture.nameList[0] ?? ""],
			/^sha256:[0-9a-f]{64}$/,
		);
		const placeList = fixture.nameList.flatMap((scenario) =>
			["f0", "f1"].flatMap((arm) =>
				[sonnet, opus].flatMap((model) =>
					[1, 2].map((number) => ({ scenario, arm, model, number })),
				),
			),
		);
		assert.equal(placeList.length, 16);
		for (const place of placeList) {
			const slot = slotDirectoryOf(directory, place);
			assert.equal(gradeIn(slot).result, "passed", slot);
		}
		for (const scenario of fixture.nameList) {
			assert.ok(existsSync(join(directory, scenario, "admission.json")));
		}
		const promptList = firstPromptList(fixture.sandbox);
		assert.equal(promptList.length, 16);
		assert.equal(
			promptList.filter((text) => text.includes(recordRequirement)).length,
			8,
		);
		assert.equal(
			promptList.filter((text) => text.includes(sourceRequirement)).length,
			8,
		);
		const modelList = modelOfRequestList(fixture.sandbox.log);
		assert.deepEqual([...new Set(modelList)].sort(), [
			"claude-opus-4-6",
			"claude-sonnet-4-6",
		]);
		for (const image of scenarioImageListOf(fixture.nameList)) {
			const held = await podman(["image", "exists", image]);
			assert.equal(held.status, 1, image);
		}
	});

	test("edge case: an execution that the model provider fails is left out, and its slot runs again in the next directory", async () => {
		const fixture = await fixtureOf({
			script: [...overloadRunList, ...executionStepList],
			count: 1,
		});
		await using _sandbox = fixture.sandbox;
		const { run, directory } = await runOf(fixture, {});
		assert.equal(run.status, 0, run.stderr);
		const place = {
			scenario: fixture.nameList[0] ?? "",
			arm: "f0",
			model: sonnet,
		};
		const first = gradeIn(slotDirectoryOf(directory, { ...place, number: 1 }));
		assert.deepEqual(
			[first.result, first.error],
			["left_out", "error.agent.provider.failed"],
		);
		assert.match(first.execution_id ?? "", /^execution_/);
		assert.equal(
			gradeIn(slotDirectoryOf(directory, { ...place, number: 2 })).result,
			"passed",
		);
	});

	test("edge case: two left out executions in a row stop the evaluation, and a resume admits the scenario again and finishes it, also when no worker takes the task of a record", async () => {
		const fixture = await fixtureOf({
			script: [...overloadRunList, ...overloadRunList, ...executionStepList],
			count: 1,
		});
		await using _sandbox = fixture.sandbox;
		const scenario = fixture.nameList[0] ?? "";
		const provider = await runOf(fixture, {});
		assert.equal(provider.run.status, 1);
		assert.ok(
			errorLineOf(provider.run).startsWith(
				'error.evaluation.execution.left_out {"error":"error.agent.provider.failed"}',
			),
			provider.run.stderr,
		);
		const place = { scenario, arm: "f0", model: sonnet };
		for (const number of [1, 2]) {
			const grade = gradeIn(
				slotDirectoryOf(provider.directory, { ...place, number }),
			);
			assert.equal(grade.result, "left_out");
		}
		assert.equal(
			existsSync(slotDirectoryOf(provider.directory, { ...place, number: 3 })),
			false,
		);
		const admission = join(provider.directory, scenario, "admission.json");
		const admittedAt = statSync(admission).mtimeMs;
		const resumed = await resumeEvaluation({
			run: provider.directory,
			client: fixture.client,
			optionList: [],
		});
		assert.equal(resumed.status, 0, resumed.stderr);
		assert.ok(statSync(admission).mtimeMs > admittedAt);
		assert.equal(
			gradeIn(slotDirectoryOf(provider.directory, { ...place, number: 3 }))
				.result,
			"passed",
		);
		assert.equal(
			existsSync(slotDirectoryOf(provider.directory, { ...place, number: 4 })),
			false,
		);
		const record = makeRecord(fixture.sandbox.directory, {
			nameList: fixture.nameList,
			requirement: recordRequirement,
			worker: "other",
		});
		const abandonedDirectory = join(fixture.sandbox.directory, "abandoned");
		const abandoned = await runEvaluation({
			file: writeJson(
				fixture.file,
				evaluationOf(fixture, {
					arm: [
						{
							name: "f1",
							format: { kind: "record", path: record },
							workflow: "coder",
						},
					],
				}),
			),
			client: fixture.client,
			directory: abandonedDirectory,
		});
		assert.equal(abandoned.run.status, 1);
		assert.ok(
			errorLineOf(abandoned.run).startsWith(
				'error.evaluation.execution.left_out {"error":"error.evaluation.execution.abandoned"}',
			),
			abandoned.run.stderr,
		);
		for (const number of [1, 2]) {
			const grade = gradeIn(
				slotDirectoryOf(abandoned.directory, {
					scenario,
					arm: "f1",
					model: sonnet,
					number,
				}),
			);
			assert.deepEqual(
				[grade.result, grade.error, grade.task_id, grade.execution_id],
				[
					"left_out",
					"error.evaluation.execution.abandoned",
					undefined,
					undefined,
				],
			);
		}
	});

	test("edge case: an evaluation that breaks its file or its set is refused before its first execution, and makes no run directory, and a resume of a directory with no evaluation is refused", async () => {
		const fixture = await fixtureOf({ script: [], count: 1 });
		await using _sandbox = fixture.sandbox;
		using empty = new PlainDirectory();
		const record = makeRecord(fixture.sandbox.directory, {
			nameList: [],
			requirement: recordRequirement,
			worker: "coder",
		});
		const invalid = "error.evaluation.file.invalid";
		const caseList: RefusalCase[] = [
			{
				name: "unknown key",
				value: { note: 1 },
				code: `${invalid} {"path":"note","reason":"unknown_key"}`,
			},
			{
				name: "shared arm",
				value: { arm: [sourceArm, sourceArm] },
				code: `${invalid} {"path":"arm","reason":"duplicated_arm"}`,
			},
			{
				name: "reserved arm",
				value: { arm: [{ ...sourceArm, name: "position" }] },
				code: `${invalid} {"path":"arm","reason":"reserved_arm"}`,
			},
			{
				name: "shared model directory",
				value: { model: [sonnet, "anthropic/claude_sonnet-4-6:off"] },
				code: `${invalid} {"path":"model","reason":"duplicated_model"}`,
			},
			{
				name: "long model",
				value: { model: [`anthropic/${"a".repeat(290)}:off`] },
				code: `${invalid} {"path":"model","reason":"model_too_long"}`,
			},
			{
				name: "repetition",
				value: { repetition: 0 },
				code: `${invalid} {"path":"repetition"`,
			},
			{
				name: "empty set",
				value: { set: { kind: "directory", path: empty.path } },
				code: `error.evaluation.set.empty {"path":"${empty.path}"}`,
			},
			{
				name: "record",
				value: {
					arm: [
						{
							name: "f1",
							format: { kind: "record", path: record },
							workflow: "coder",
						},
					],
				},
				code: `error.evaluation.format.missing {"arm":"f1","scenario":"${fixture.nameList[0]}"}`,
			},
		];
		for (const item of caseList) {
			const { run } = await runOf(fixture, item.value);
			assert.equal(run.status, 1, item.name);
			assert.ok(
				errorLineOf(run).startsWith(item.code),
				`${item.name}: ${run.stderr}`,
			);
			assert.equal(existsSync(fixture.directory), false, item.name);
		}
		const unknown = join(fixture.sandbox.directory, "unknown");
		const resumed = await resumeEvaluation({
			run: unknown,
			client: fixture.client,
			optionList: [],
		});
		assert.equal(resumed.status, 1);
		assert.equal(
			errorLineOf(resumed),
			`error.evaluation.run.unknown {"path":"${unknown}"}`,
		);
		const usageList = [
			["--size", "2"],
			["--cost-limit", "10"],
			["--concurrency", "2"],
		];
		for (const optionList of usageList) {
			const refused = await endOf(
				startEvaluation({
					file: fixture.file,
					client: fixture.client,
					directory: fixture.directory,
					optionList,
				}),
			);
			assert.equal(refused.status, 2, optionList.join(" "));
		}
		const directed = await resumeEvaluation({
			run: unknown,
			client: fixture.client,
			optionList: ["--directory", fixture.directory],
		});
		assert.equal(directed.status, 2, directed.stderr);
	});

	test("edge case: the limit of money stops an evaluation between two executions, with no left out grade, and a resume with a higher limit finishes it", async () => {
		const fixture = await fixtureOf({
			script: Array.from({ length: 3 }, () => executionStepList)
				.flat()
				.map(usageStepOf),
			count: 1,
		});
		await using _sandbox = fixture.sandbox;
		const { run, directory } = await runOf(fixture, {
			repetition: 3,
			cost_limit_usd: 0.5,
		});
		assert.equal(run.status, 1);
		assert.ok(
			errorLineOf(run).startsWith("error.evaluation.limit.cost"),
			run.stderr,
		);
		const place = {
			scenario: fixture.nameList[0] ?? "",
			arm: "f0",
			model: sonnet,
		};
		assert.deepEqual(
			[1, 2].map(
				(number) =>
					gradeIn(slotDirectoryOf(directory, { ...place, number })).result,
			),
			["passed", "passed"],
		);
		assert.equal(
			existsSync(slotDirectoryOf(directory, { ...place, number: 3 })),
			false,
		);
		const resumed = await resumeEvaluation({
			run: directory,
			client: fixture.client,
			optionList: ["--cost-limit", "10", "--concurrency", "2"],
		});
		assert.equal(resumed.status, 0, resumed.stderr);
		assert.equal(
			gradeIn(slotDirectoryOf(directory, { ...place, number: 3 })).result,
			"passed",
		);
		const stored = JSON.parse(
			readFileSync(join(directory, "evaluation.json"), "utf8"),
		);
		assert.deepEqual([stored.cost_limit_usd, stored.concurrency], [10, 2]);
		const sized = await resumeEvaluation({
			run: directory,
			client: fixture.client,
			optionList: ["--size", "2"],
		});
		assert.equal(sized.status, 1);
		assert.equal(
			errorLineOf(sized),
			'error.evaluation.file.invalid {"path":"set.size","reason":"unknown_key"}',
		);
	});

	test("edge case: a signal to the runner stops its client run, leaves that execution out with the error of a stopped client, and starts no second execution", async () => {
		const fixture = await fixtureOf({
			script: [bashStepOf(holdCommandOf(holdMarker)), ...executionStepList],
			count: 1,
		});
		await using _sandbox = fixture.sandbox;
		const source = startEvaluation({
			file: writeJson(fixture.file, evaluationOf(fixture, {})),
			client: fixture.client,
			directory: fixture.directory,
		});
		await waitForHold({ directory: fixture.directory, source, expected: 1 });
		source.child.kill("SIGTERM");
		const run = await endOf(source);
		assert.equal(run.status, 1, run.stderr);
		assert.ok(
			errorLineOf(run).startsWith(
				'error.evaluation.execution.left_out {"error":"error.execution.client.stopped"}',
			),
			run.stderr,
		);
		const place = {
			scenario: fixture.nameList[0] ?? "",
			arm: "f0",
			model: sonnet,
		};
		const directory = runDirectoryIn(fixture.directory);
		const grade = gradeIn(slotDirectoryOf(directory, { ...place, number: 1 }));
		assert.deepEqual(
			[grade.result, grade.error],
			["left_out", "error.execution.client.stopped"],
		);
		assert.match(grade.execution_id ?? "", /^execution_/);
		assert.equal(
			existsSync(slotDirectoryOf(directory, { ...place, number: 2 })),
			false,
		);
		assert.equal(await agentContainerCountOf(fixture.sandbox.network), 0);
	});

	test("edge case: several executions of one scenario run at once, never more than the concurrency, and the next scenario waits for the last grade", async () => {
		const holdList: Step[] = [
			bashStepOf(holdCommandOf(holdMarker)),
			...executionStepList,
		];
		const fixture = await fixtureOf({
			script: Object.fromEntries(
				keyList.map((key) => [key, [...holdList, ...holdList]]),
			),
			count: 2,
		});
		await using _sandbox = fixture.sandbox;
		const armList = keyList.map((key) => ({
			name: key,
			format: {
				kind: "record",
				path: makeRecord(join(fixture.sandbox.directory, key), {
					nameList: fixture.nameList,
					requirement: `${recordRequirement} ${key}`,
					worker: "coder",
				}),
			},
			workflow: "coder",
		}));
		const source = startEvaluation({
			file: writeJson(
				fixture.file,
				evaluationOf(fixture, { arm: armList, concurrency: 2 }),
			),
			client: fixture.client,
			directory: fixture.directory,
		});
		const containerCountList = await releaseHold({
			directory: fixture.directory,
			source,
			expectedList: [2, 1, 2, 1],
			network: fixture.sandbox.network,
		});
		const run = await endOf(source);
		assert.equal(run.status, 0, run.stderr);
		assert.deepEqual(containerCountList, [2, 1, 2, 1]);
		const directory = runDirectoryIn(fixture.directory);
		const [first = "", second = ""] = fixture.nameList;

		const gradeTimeList = keyList.map(
			(arm) =>
				statSync(
					join(
						slotDirectoryOf(directory, {
							scenario: first,
							arm,
							model: sonnet,
							number: 1,
						}),
						"grade.json",
					),
				).mtimeMs,
		);
		const startList = keyList.flatMap((arm) =>
			recordListOf(
				join(
					slotDirectoryOf(directory, {
						scenario: second,
						arm,
						model: sonnet,
						number: 1,
					}),
					"root",
				),
				"execution",
			).map((text) => Number((text.match(/^started_at: (\d+)$/m) ?? [])[1])),
		);
		assert.equal(startList.length, 3);
		assert.ok(Math.min(...startList) >= Math.max(...gradeTimeList));
		for (const [arm, scenario] of keyList.flatMap((arm) =>
			[first, second].map((scenario) => [arm, scenario] as const),
		)) {
			assert.equal(
				gradeIn(
					slotDirectoryOf(directory, {
						scenario,
						arm,
						model: sonnet,
						number: 1,
					}),
				).result,
				"passed",
			);
		}
	});

	test("edge case: a resume grades what a stopped evaluation left, leaves out an abandoned or an ambiguous execution and runs its slot again, passes by a counted scenario, and runs no execution of a scenario that its admission now refuses and removes its images", async () => {
		const holdList: Step[] = [
			bashStepOf(holdCommandOf(holdMarker)),
			...executionStepList,
		];
		const againList = [...executionStepList, ...holdList, ...executionStepList];
		const onceList = [...executionStepList, ...holdList];
		const fixture = await fixtureOf({
			script: {
				"key-a": againList,
				"key-b": onceList,
				"key-c": againList,
				"key-d": onceList,
			},
			count: 3,
		});
		await using _sandbox = fixture.sandbox;
		const [counted = "", stopped = "", refused = ""] = fixture.nameList;
		const armList = resumeKeyList.map((key) =>
			keyedArmOf(fixture, { key, nameList: fixture.nameList }),
		);
		const source = startEvaluation({
			file: writeJson(
				fixture.file,
				evaluationOf(fixture, { arm: armList, concurrency: 4 }),
			),
			client: fixture.client,
			directory: fixture.directory,
		});
		const heldList = await waitForHold({
			directory: fixture.directory,
			source,
			expected: 4,
		});
		await podman([
			"rmi",
			"--force",
			"--ignore",
			`kanthord-scenario-${stopped}-verifier`,
		]);
		for (const path of heldList) {
			writeFileSync(releasePathOf(path), "");
		}
		const run = await endOf(source);
		assert.equal(run.status, 1);
		assert.ok(
			errorLineOf(run).startsWith("error.grade.verifier.unavailable"),
			run.stderr,
		);
		const directory = runDirectoryIn(fixture.directory);
		const [oneList = [], twoList = []] = [1, 2].map((number) =>
			resumeKeyList.map((arm) =>
				sonnetSlotOf({ run: directory, scenario: stopped, arm, number }),
			),
		);
		const [aOne = "", bOne = "", cOne = "", sentenceSlot = ""] = oneList;
		const [aTwo = "", bTwo = "", cTwo = "", dTwo = ""] = twoList;
		for (const key of resumeKeyList) {
			assert.equal(
				gradeIn(
					sonnetSlotOf({
						run: directory,
						scenario: counted,
						arm: key,
						number: 1,
					}),
				).result,
				"passed",
			);
		}
		assert.deepEqual(
			oneList.map((slot) => existsSync(join(slot, "grade.json"))),
			[false, false, false, false],
		);
		assert.equal(existsSync(join(directory, refused)), false);
		const countedAdmission = join(directory, counted, "admission.json");
		const admittedAt = statSync(countedAdmission).mtimeMs;
		rmSync(join(aOne, "root", "task"), {
			recursive: true,
		});
		const ambiguousRemote = join(cOne, "remote.git");
		remoteGit(ambiguousRemote, ["branch", "other", "main"]);
		const sentenceRemote = join(sentenceSlot, "remote.git");
		for (const branch of branchListIn(sentenceRemote)) {
			remoteGit(sentenceRemote, ["branch", "--delete", "--force", branch]);
		}
		const [sentenceRecord = ""] = recordPathListIn(join(sentenceSlot, "root"));
		writeFileSync(
			sentenceRecord,
			readFileSync(sentenceRecord, "utf8").replace(
				/## Error\n$/,
				`## Error\n\n${sentenceError}\n`,
			),
		);
		assert.ok(
			readFileSync(sentenceRecord, "utf8").endsWith(`${sentenceError}\n`),
		);
		writeFileSync(
			join(fixture.set, refused, "reference.patch"),
			"not a patch\n",
		);
		const resumed = await resumeEvaluation({
			run: directory,
			client: fixture.client,
			optionList: [],
		});
		assert.equal(resumed.status, 0, resumed.stderr);
		assert.equal(statSync(countedAdmission).mtimeMs, admittedAt);
		const abandoned = gradeIn(aOne);
		assert.deepEqual(
			[abandoned.result, abandoned.error, abandoned.task_id],
			["left_out", "error.evaluation.execution.abandoned", undefined],
		);
		const ambiguous = gradeIn(cOne);
		assert.deepEqual(
			[ambiguous.result, ambiguous.error],
			["left_out", "error.grade.branch.ambiguous"],
		);
		assert.ok(existsSync(join(cOne, "change.bundle")));
		assert.deepEqual(
			[
				gradeIn(aTwo).result,
				gradeIn(bOne).result,
				gradeIn(cTwo).result,
				gradeIn(sentenceSlot).result,
			],
			["passed", "passed", "passed", "unpublished"],
		);
		assert.deepEqual(
			[bTwo, dTwo].map((slot) => existsSync(slot)),
			[false, false],
		);
		const admission = JSON.parse(
			readFileSync(join(directory, refused, "admission.json"), "utf8"),
		);
		assert.equal(admission.result, "refused");
		assert.equal(existsSync(join(directory, refused, "key-a")), false);
		for (const image of scenarioImageListOf([refused])) {
			const held = await podman(["image", "exists", image]);
			assert.equal(held.status, 1, image);
		}
	});

	test("edge case: a resume grows a set of DeepSWE and runs its new tasks only, refuses a smaller size, and refuses a record that changed", async (t) => {
		await using sandbox = await sandboxOf([
			...executionStepList,
			...executionStepList,
		]);
		const taskList = [
			await harborTaskOf(sandbox.directory),
			await harborTaskOf(sandbox.directory),
		];
		t.after(() => removeDeepsweImage(taskList));
		const set = makeDeepsweSet(sandbox.directory, taskList);
		const record = makeRecord(sandbox.directory, {
			nameList: taskList.map((task) => task.id),
			requirement: recordRequirement,
			worker: "coder",
		});
		const client = clientFileOf(sandbox);
		const pinList = ["--root", set.root, "--image-file", set.imageFile];
		const first = await runEvaluation({
			file: writeJson(join(sandbox.directory, "evaluation.json"), {
				version: 1,
				set: { kind: "deepswe", size: 1, commit: set.commit },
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
			client,
			directory: join(sandbox.directory, "evals"),
			optionList: pinList,
		});
		assert.equal(first.run.status, 0, first.run.stderr);
		const directory = first.directory;
		const [drawn = ""] = scenarioListIn(directory);
		assert.equal(scenarioListIn(directory).length, 1);
		const gradedAt = statSync(
			join(
				sonnetSlotOf({ run: directory, scenario: drawn, arm: "f1", number: 1 }),
				"grade.json",
			),
		).mtimeMs;
		const grown = await resumeEvaluation({
			run: directory,
			client,
			optionList: ["--size", "2", ...pinList],
		});
		assert.equal(grown.status, 0, grown.stderr);
		const added =
			scenarioListIn(directory).find((name) => name !== drawn) ?? "";
		assert.deepEqual(
			scenarioListIn(directory).sort(),
			taskList.map((task) => task.id).sort(),
		);
		assert.equal(
			statSync(
				join(
					sonnetSlotOf({
						run: directory,
						scenario: drawn,
						arm: "f1",
						number: 1,
					}),
					"grade.json",
				),
			).mtimeMs,
			gradedAt,
		);
		assert.equal(
			gradeIn(
				sonnetSlotOf({ run: directory, scenario: added, arm: "f1", number: 1 }),
			).result,
			"passed",
		);
		const stored = JSON.parse(
			readFileSync(join(directory, "evaluation.json"), "utf8"),
		);
		assert.equal(stored.set.size, 2);
		assert.deepEqual(
			Object.keys(stored.arm[0].format.digest).sort(),
			scenarioListIn(directory).sort(),
		);
		const smaller = await resumeEvaluation({
			run: directory,
			client,
			optionList: ["--size", "1", ...pinList],
		});
		assert.equal(smaller.status, 1);
		assert.equal(
			errorLineOf(smaller),
			'error.evaluation.size.smaller {"size":1}',
		);
		appendFileSync(join(record, drawn, "task.md"), " ");
		const changed = await resumeEvaluation({
			run: directory,
			client,
			optionList: pinList,
		});
		assert.equal(changed.status, 1);
		assert.equal(
			errorLineOf(changed),
			`error.evaluation.format.changed {"arm":"f1","scenario":"${drawn}"}`,
		);
	});
});
