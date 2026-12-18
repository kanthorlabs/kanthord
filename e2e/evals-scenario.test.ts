import assert from "node:assert/strict";
import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { pathToFileURL } from "node:url";
import { buildImage, endOf, podman, type Run, start } from "./support/agent.ts";
import {
	commitStep,
	configOf,
	doneStep,
	outputStep,
	runtimeOf,
	validate,
} from "./support/client.ts";
import { toolResultTextOf } from "./support/client-run.ts";
import { admitCommand } from "./support/harbor.ts";
import { layerRaceLine, racedCountOf, racePodmanOf } from "./support/race.ts";
import type { Step } from "./support/sandbox.ts";
import {
	type HeldSandbox,
	keepFailedSandbox,
	sandboxOf,
} from "./support/sandbox.ts";
import {
	admissionOf,
	ancestorTag,
	archiveIgnoredEdit,
	editScenario,
	failToPass,
	floodRunText,
	gradeOf,
	keepEnvironmentImage,
	laterBranch,
	laterTag,
	noGitEnvironmentText,
	PlainDirectory,
	passToPass,
	refCommand,
	referenceStepList,
	refStep,
	remoteGit,
	runAdmit,
	runDirectoryOf,
	runScenario,
	type ScenarioPlace,
	type ScenarioRun,
	type SourceEdit,
	scenarioJsonOf,
	scenarioOf,
	sumText,
	taskTextOf,
	writeStepOf,
} from "./support/scenario.ts";

interface Execution extends ScenarioRun {
	sandbox: HeldSandbox;
	place: ScenarioPlace;
}

interface ExecutionCase {
	script: Step[];
	edit?: Record<string, string>;
}

interface FormCase {
	position?: string;
	scenario?: Record<string, unknown>;
	task?: string;
	environment?: string;
	code: string;
}

const taskText = taskTextOf(["node --test"]);
const imageKindList = ["verifier", "agent", "environment"];
const startedNameList: string[] = [];
const completedStatus = 3;

const removeScenarioImage = async (): Promise<void> => {
	const nameList = startedNameList
		.splice(0)
		.flatMap((name) =>
			imageKindList.map((kind) => `kanthord-scenario-${name}-${kind}`),
		);
	if (nameList.length > 0) {
		await podman(["rmi", "--force", "--ignore", ...nameList]);
	}
};

const clientFileOf = (sandbox: HeldSandbox): string => {
	const file = join(sandbox.directory, "client.json");
	writeFileSync(
		file,
		configOf({ network: sandbox.network, fake: sandbox.fake }),
	);
	return file;
};

const scenarioIn = (
	directory: string,
	edit: SourceEdit = {},
): ScenarioPlace => {
	const place = scenarioOf(directory, edit);
	startedNameList.push(place.name);
	return place;
};

const executeScenario = async (item: ExecutionCase): Promise<Execution> => {
	const sandbox = await sandboxOf(item.script);
	const place = scenarioIn(sandbox.directory);
	editScenario(place, item.edit ?? {});
	const result = await runScenario(place, {
		client: clientFileOf(sandbox),
		directory: join(sandbox.directory, "evals"),
	});
	return { ...result, sandbox, place };
};

const formEditOf = (
	place: ScenarioPlace,
	item: FormCase,
): Record<string, string> => {
	const href = pathToFileURL(place.source.path).href;
	const scenario = {
		...scenarioJsonOf(place.source),
		...(item.position === undefined
			? {}
			: { repository: `${href}#${item.position}` }),
		...item.scenario,
	};
	return {
		"scenario.json": JSON.stringify(scenario),
		...(item.task === undefined ? {} : { "task.md": item.task }),
		...(item.environment === undefined
			? {}
			: { "environment/Containerfile": item.environment }),
	};
};

const plainClientFileOf = (directory: string): string => {
	const file = join(directory, "client.json");
	writeFileSync(file, configOf({ network: "kanthord-none", fake: "none" }));
	return file;
};

const resultMapOf = (
	nameList: string[],
	result: string,
): Record<string, string> =>
	Object.fromEntries(nameList.map((name) => [name, result]));

const assertNamed = (line: string, nameList: string[]): void => {
	for (const name of nameList) {
		assert.ok(line.includes(name), `${name}: ${line}`);
	}
};

const errorLineOf = (run: Run): string =>
	run.stderr.split("\n").find((line) => line.startsWith("error.")) ?? "";

const brokenReferencePatch = [
	"diff --git a/src/sum-all.ts b/src/sum-all.ts",
	"new file mode 100644",
	"--- /dev/null",
	"+++ b/src/sum-all.ts",
	"@@ -0,0 +1 @@",
	"+export const sumAll = (list: number[]): number => list.reduce((total, item) => total + item, 0);",
	"",
].join("\n");

describe("evals: a scenario and its hidden verification", () => {
	before(buildImage);
	before(keepEnvironmentImage);
	after(removeScenarioImage);
	keepFailedSandbox();

	test("happy case: a script that commits the reference change is admitted, completes, and passes the hidden verification, and the clean-up keeps a bundle of its branch", async () => {
		const execution = await executeScenario({
			script: [...referenceStepList, outputStep, doneStep],
		});
		await using _sandbox = execution.sandbox;
		const { run, directory, place } = execution;
		assert.equal(run.status, 0, run.stderr);
		const admission = admissionOf(directory);
		assert.equal(admission.result, "admitted");
		assert.equal(admission.run.length, 6);
		const grade = gradeOf(directory);
		assert.equal(grade.result, "passed");
		assert.equal(grade.scenario, place.name);
		assert.match(grade.digest, /^sha256:[0-9a-f]{64}$/);
		assert.match(grade.execution_id, /^execution_/);
		assert.deepEqual(grade.fail_to_pass, resultMapOf(failToPass, "passed"));
		assert.deepEqual(grade.pass_to_pass, resultMapOf(passToPass, "passed"));
		assert.ok((grade.started_at ?? 0) <= (grade.ended_at ?? 0));
		const root = join(directory, "1", "root");
		assert.equal(runtimeOf(root, grade.task_id).status, completedStatus);
		const validated = await validate(root);
		assert.equal(validated.status, 0, validated.stderr);
		const head = remoteGit(place.source.path, [
			"bundle",
			"list-heads",
			join(directory, "1", "change.bundle"),
		]);
		assert.equal(
			head.trim(),
			`${grade.commit} refs/heads/kanthord/${grade.task_id}`,
		);
		assert.equal(existsSync(join(directory, "1", "remote.git")), false);
		assert.equal(
			existsSync(join(directory, "1", "client", "repository")),
			false,
		);
	});

	test("edge case: an execution that commits nothing is unpublished, with no run of the verifier", async () => {
		const execution = await executeScenario({
			script: [outputStep, doneStep],
		});
		await using _sandbox = execution.sandbox;
		assert.equal(execution.run.status, 0, execution.run.stderr);
		const grade = gradeOf(execution.directory);
		assert.equal(grade.result, "unpublished");
		assert.equal(grade.commit, undefined);
		assert.equal(grade.fail_to_pass, undefined);
		assert.equal(grade.unpublished_change, undefined);
		const one = join(execution.directory, "1");
		assert.equal(existsSync(join(one, "report")), false);
		assert.equal(existsSync(join(one, "change.bundle")), false);
		assert.equal(existsSync(join(one, "remote.git")), false);
	});

	test("edge case: a script that changes a hidden test gets the hidden test put back, and fails", async () => {
		const execution = await executeScenario({
			script: [
				writeStepOf(
					"src/sum-all.ts",
					"export const sumAll = (_list: unknown[]): number => 6;\n",
				),
				writeStepOf(
					"test/sum-all.test.ts",
					[
						'import { test } from "node:test";',
						'test("adds each number", () => {});',
						'test("refuses a text", () => {});',
						"",
					].join("\n"),
				),
				commitStep,
				outputStep,
				doneStep,
			],
		});
		await using _sandbox = execution.sandbox;
		assert.equal(execution.run.status, 0, execution.run.stderr);
		const grade = gradeOf(execution.directory);
		assert.equal(grade.result, "failed");
		assert.deepEqual(grade.fail_to_pass, {
			"adds each number": "passed",
			"refuses a text": "failed",
		});
		assert.deepEqual(grade.pass_to_pass, resultMapOf(passToPass, "passed"));
	});

	test("edge case: a change that the verifier cannot use fails each test of fail_to_pass, when the change does not parse and when the report holds no test", async () => {
		const caseList = [
			{
				script: [
					writeStepOf("src/sum-all.ts", "export const sumAll = (\n"),
					commitStep,
					outputStep,
					doneStep,
				],
				passResult: "passed",
			},
			{
				script: [
					writeStepOf("src/sum.ts", `${sumText}process.exit(0);\n`),
					commitStep,
					outputStep,
					doneStep,
				],
				passResult: "failed",
			},
		];
		await using stack = new AsyncDisposableStack();
		const executionList = await Promise.all(caseList.map(executeScenario));
		for (const execution of executionList) {
			stack.use(execution.sandbox);
		}
		for (const [position, execution] of executionList.entries()) {
			assert.equal(execution.run.status, 0, execution.run.stderr);
			const grade = gradeOf(execution.directory);
			assert.equal(grade.result, "failed");
			assert.deepEqual(grade.fail_to_pass, resultMapOf(failToPass, "failed"));
			assert.deepEqual(
				grade.pass_to_pass,
				resultMapOf(passToPass, caseList[position]?.passResult ?? ""),
			);
		}
	});

	test("edge case: the repository of an execution ends at its position, with the ancestor tag and no later commit", async () => {
		const execution = await executeScenario({
			script: [refStep, outputStep, doneStep],
		});
		await using _sandbox = execution.sandbox;
		assert.equal(execution.run.status, 0, execution.run.stderr);
		const text = toolResultTextOf(execution.sandbox, refCommand);
		const lineList = text.split("\n").filter((line) => line !== "");
		assert.deepEqual(lineList, [
			"refs/heads/main",
			`refs/tags/${ancestorTag}`,
			"2",
		]);
		assert.equal(text.includes(laterTag), false);
		assert.equal(text.includes(laterBranch), false);
	});

	test("edge case: a scenario that fails its admission is refused, with the name of each test that broke a rule, and no execution", async () => {
		using plain = new PlainDirectory();
		const directory = plain.path;
		const client = plainClientFileOf(directory);
		const caseList = [
			{
				scenario: {
					fail_to_pass: [...failToPass, ...passToPass],
					pass_to_pass: [],
				},
				reference: undefined,
				testList: passToPass,
			},
			{
				scenario: {},
				reference: brokenReferencePatch,
				testList: ["refuses a text"],
			},
			{
				scenario: {},
				reference: "not a patch\n",
				testList: [...failToPass, ...passToPass],
			},
		];
		for (const item of caseList) {
			const base = join(directory, String(caseList.indexOf(item)));
			const place = scenarioIn(base);
			editScenario(place, {
				"scenario.json": JSON.stringify({
					...scenarioJsonOf(place.source),
					...item.scenario,
				}),
				...(item.reference === undefined
					? {}
					: { "reference.patch": item.reference }),
			});
			const { run, directory: output } = await runScenario(place, {
				client,
				directory: join(base, "evals"),
			});
			assert.equal(run.status, 1, run.stderr);
			const line = errorLineOf(run);
			assert.ok(line.startsWith("error.scenario.admission.refused"), line);
			assertNamed(line, item.testList);
			const admission = admissionOf(output);
			assert.equal(admission.result, "refused");
			assert.equal(admission.run.length, 6);
			assert.equal(admission.error, "error.scenario.admission.refused");
			assert.equal(existsSync(join(output, "1")), false);
		}
	});

	test("edge case: a scenario that breaks its form, or an environment with no git, is refused before its admission", async () => {
		using plain = new PlainDirectory();
		const directory = plain.path;
		const client = plainClientFileOf(directory);
		const invalid = "error.scenario.record.invalid";
		const caseList: FormCase[] = [
			{
				position: "main",
				code: `${invalid} {"path":"repository","reason":"position_not_a_commit"}`,
			},
			{
				scenario: { pass_to_pass: failToPass.slice(0, 1) },
				code: `${invalid} {"path":"","reason":"duplicated_test"}`,
			},
			{
				scenario: { fail_to_pass: [] },
				code: `${invalid} {"path":"fail_to_pass","reason":"too_small"}`,
			},
			{
				scenario: { note: "x" },
				code: `${invalid} {"path":"note","reason":"unknown_key"}`,
			},
			{
				task: taskText.replace(
					"version: 1\n",
					"version: 1\nid: task_01KCT3V4X3E0M5Q8YJ8W3N6T4B\n",
				),
				code: 'error.task.column.unknown {"column":"id"}',
			},
			{
				task: taskText.replace(
					"version: 1\n",
					"version: 1\nbindings:\n  repository: 'file:///x#main'\n",
				),
				code: 'error.task.column.unknown {"column":"bindings"}',
			},
			{
				task: taskText.replace(
					"`sum` of `src/sum.ts` keeps its behaviour.\n",
					"",
				),
				code: 'error.task.criterion.empty {"path":"criterion"}',
			},
			{
				environment: noGitEnvironmentText,
				code: 'error.scenario.environment.unusable {"program":"git"}',
			},
		];
		const resultList = await Promise.all(
			caseList.map(async (item, position) => {
				const base = join(directory, String(position));
				const place = scenarioIn(base);
				editScenario(place, formEditOf(place, item));
				const result = await runScenario(place, {
					client,
					directory: join(base, "evals"),
				});
				return { ...result, code: item.code };
			}),
		);
		for (const result of resultList) {
			assert.equal(result.run.status, 1, result.run.stderr);
			const line = errorLineOf(result.run);
			assert.equal(line, result.code);
			assert.equal(existsSync(join(result.directory, "admission.json")), false);
		}
	});
});

describe("evals: the admission of a scenario for its author", () => {
	before(buildImage);
	before(keepEnvironmentImage);
	after(removeScenarioImage);

	test("happy case: admit.ts admits the scenario with six runs of its verifier, and starts no execution", async () => {
		using plain = new PlainDirectory();
		const directory = plain.path;
		const place = scenarioIn(directory);
		const { run, directory: output } = await runAdmit(
			place,
			join(directory, "evals"),
		);
		assert.equal(run.status, 0, run.stderr);
		const admission = admissionOf(output);
		assert.equal(admission.result, "admitted");
		assert.deepEqual(
			admission.run.map((item) => item.patch),
			["empty", "empty", "empty", "reference", "reference", "reference"],
		);
		assert.deepEqual(admission.run[0], {
			patch: "empty",
			fail_to_pass: resultMapOf(failToPass, "failed"),
			pass_to_pass: resultMapOf(passToPass, "passed"),
		});
		assert.equal(existsSync(join(output, "1")), false);
	});

	test("edge case: a scenario is admitted when its repository leaves a file out of an archive and its verifier prints more than the runner keeps", async () => {
		using plain = new PlainDirectory();
		const place = scenarioIn(plain.path, archiveIgnoredEdit);
		editScenario(place, { "verifier/run.sh": floodRunText });
		const { run, directory: output } = await runAdmit(
			place,
			join(plain.path, "evals"),
		);
		assert.equal(run.status, 0, run.stderr);
		assert.equal(admissionOf(output).result, "admitted");
	});

	test("edge case: a build that meets a layer that another removal took is run once more, and a build that meets it twice fails with its error", async () => {
		using plain = new PlainDirectory();
		const place = scenarioIn(plain.path);
		const race = racePodmanOf(plain.path);
		const raced = await endOf(
			start(
				admitCommand,
				[place.path, "--directory", join(plain.path, "evals")],
				{ env: race.env },
			),
		);
		assert.equal(raced.status, 0, raced.stderr);
		const output = runDirectoryOf(join(plain.path, "evals"), place.name);
		assert.equal(admissionOf(output).result, "admitted");
		const imageCount = racedCountOf(race);
		assert.equal(imageCount, imageKindList.length);
		const twice = await endOf(
			start(
				admitCommand,
				[place.path, "--directory", join(plain.path, "always")],
				{ env: { ...race.env, FAKE_PODMAN_RACE: "always" } },
			),
		);
		assert.equal(twice.status, 1, twice.stderr);
		assert.equal(
			errorLineOf(twice),
			`error.scenario.image.failed ${JSON.stringify({ image: "environment", reason: layerRaceLine })}`,
		);
		assert.equal(racedCountOf(race) - imageCount, 2);
	});
});
