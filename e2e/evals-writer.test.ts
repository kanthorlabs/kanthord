import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { buildImage } from "./support/agent.ts";
import { bashStepOf, configOf, doneStep } from "./support/client.ts";
import { clientFileOf, errorLineOf, writeJson } from "./support/evaluation.ts";
import { type HarborTask, statement } from "./support/harbor.ts";
import { keepFailedSandbox, type Step, sandboxOf } from "./support/sandbox.ts";
import { PlainDirectory } from "./support/scenario.ts";
import {
	alignedCommand,
	type Draft,
	digestOf,
	draftStepListOf,
	drawOrderOf,
	eventCostOf,
	frontMatterOf,
	goodDraft,
	keptCommand,
	makeWriterSet,
	makeWriterTaskList,
	nameOf,
	promptListOf,
	removeWriterImage,
	revisionName,
	runWriter,
	sectionOf,
	signalStep,
	taskDirectoryOf,
	taskTextOf,
	treeOf,
	writerModel,
	writingRecordOf,
} from "./support/writer.ts";

interface RefusedCase {
	code: string;
	firstStepList: (task: HarborTask) => Step[];
}

const madeTaskList: HarborTask[] = [];

const madeTaskListOf = async (
	directory: string,
	count: number,
): Promise<HarborTask[]> => {
	const taskList = await makeWriterTaskList(directory, count);
	madeTaskList.push(...taskList);
	return taskList;
};

const refusedCaseList: RefusedCase[] = [
	{
		code: "error.format.writing.signalled",
		firstStepList: () => [signalStep, ...draftStepListOf(goodDraft)],
	},
	{
		code: "error.format.record.invalid",
		firstStepList: () =>
			draftStepListOf({
				...goodDraft,
				criterion: `${goodDraft.criterion}\n\n## Scope\n\nOnly \`src/\`.`,
			}),
	},
	{
		code: "error.format.record.task_id",
		firstStepList: (task) =>
			draftStepListOf({
				...goodDraft,
				criterion: `${goodDraft.criterion} It is the task ${task.id}.`,
			}),
	},
	{
		code: "error.format.command.failed",
		firstStepList: () =>
			draftStepListOf({
				...goodDraft,
				verification: [alignedCommand, "test -f nothing.txt"],
			}),
	},
	{
		code: "error.format.verification.unaligned",
		firstStepList: () =>
			draftStepListOf({ ...goodDraft, verification: [keptCommand] }),
	},
	{
		code: "error.format.verification.invalid",
		firstStepList: () => draftStepListOf({ ...goodDraft, verification: [] }),
	},
];

interface FrozenParams {
	task: HarborTask;
	draft: Draft;
}

const assertFrozen = (directory: string, { task, draft }: FrozenParams) => {
	const text = taskTextOf(directory, task.id);
	const head = frontMatterOf(text);
	assert.deepEqual(head.verification, draft.verification);
	assert.deepEqual(head.label, { worker: "coder" });
	assert.equal(sectionOf(text, "Requirement"), statement);
	assert.equal(sectionOf(text, "Criterion"), draft.criterion);
	assert.equal(writingRecordOf(directory, task.id).digest, digestOf(text));
};

describe("evals: the writer of F1", () => {
	before(buildImage);
	after(() => removeWriterImage(madeTaskList.splice(0)));
	keepFailedSandbox();

	test("happy case: the writer freezes the record of one task with the name and the label from code, the requirement of F0, and the criterion and the aligned commands of the model, and a second run starts no container and changes no file", async () => {
		using place = new PlainDirectory();
		const [task] = await madeTaskListOf(place.path, 1);
		assert.ok(task !== undefined);
		const set = makeWriterSet(place.path, {
			taskList: [task],
			digitTask: task,
		});
		const name = nameOf(set.commit, task.id);
		assert.match(name, /^[0-9]{12}$/);
		await using sandbox = await sandboxOf(draftStepListOf(goodDraft));
		const directory = join(place.path, "format");
		const params = { set, client: clientFileOf(sandbox), directory, size: 1 };
		const first = await runWriter(params);
		assert.equal(first.status, 0, first.stderr);
		const text = taskTextOf(directory, task.id);
		assert.equal(frontMatterOf(text).name, name);
		assertFrozen(directory, { task: task, draft: goodDraft });
		const record = writingRecordOf(directory, task.id);
		assert.equal(record.version, 1);
		assert.equal(record.scenario, task.id);
		assert.equal(record.model, writerModel);
		assert.equal(record.writing.length, 1);
		assert.equal(record.writing[0]?.result, "frozen");
		assert.equal(record.writing[0]?.error, undefined);
		const event = join(
			taskDirectoryOf(directory, task.id),
			"writing",
			"1",
			"event.jsonl",
		);
		const cost = eventCostOf(event);
		assert.ok(cost > 0, String(cost));
		assert.equal(
			record.writing[0]?.measurement?.llm?.cost,
			Number(cost.toFixed(6)),
		);
		const promptList = promptListOf(sandbox);
		assert.equal(promptList.length, 3);
		for (const prompt of promptList) {
			assert.ok(prompt.includes(statement), prompt);
			assert.ok(prompt.includes(name), prompt);
			assert.ok(!prompt.includes(task.id), prompt);
		}
		const summary = JSON.parse(first.stdout);
		assert.equal(summary.name, revisionName);
		assert.equal(summary.model, writerModel);
		assert.deepEqual(summary.task, [
			{
				scenario: task.id,
				digest: digestOf(text),
				writing: 1,
				cost: record.writing[0]?.measurement?.llm?.cost,
			},
		]);
		const tree = treeOf(directory);
		const second = await runWriter(params);
		assert.equal(second.status, 0, second.stderr);
		assert.equal(promptListOf(sandbox).length, 3);
		assert.deepEqual(treeOf(directory), tree);
	});

	test("edge case: a writing that a tool call signals, a criterion with a level 2 heading, the task id, a command that fails with the reference change, a verification that passes at the position, or no command is refused, and the task is written again", async () => {
		using place = new PlainDirectory();
		const taskList = await madeTaskListOf(place.path, refusedCaseList.length);
		const set = makeWriterSet(place.path, { taskList });
		const script: Record<string, Step[]> = {};
		for (const [position, task] of taskList.entries()) {
			const refusedCase = refusedCaseList[position];
			assert.ok(refusedCase !== undefined);
			script[nameOf(set.commit, task.id)] = [
				...refusedCase.firstStepList(task),
				...draftStepListOf(goodDraft),
			];
		}
		await using sandbox = await sandboxOf(script);
		const directory = join(place.path, "format");
		const run = await runWriter({
			set,
			client: clientFileOf(sandbox),
			directory,
			size: taskList.length,
		});
		assert.equal(run.status, 0, run.stderr);
		for (const [position, task] of taskList.entries()) {
			assertFrozen(directory, { task: task, draft: goodDraft });
			const record = writingRecordOf(directory, task.id);
			assert.deepEqual(
				record.writing.map((writing) => [writing.result, writing.error]),
				[
					["refused", refusedCaseList[position]?.code],
					["frozen", undefined],
				],
				task.id,
			);
			assert.ok((record.writing[0]?.measurement?.llm?.cost ?? 0) > 0, task.id);
		}
	});

	test("edge case: three refused writings end the writer with no record for the task, and the record of another task of the set stays", async () => {
		using place = new PlainDirectory();
		const taskList = await madeTaskListOf(place.path, 2);
		const set = makeWriterSet(place.path, { taskList });
		const [frozenId = "", unwrittenId = ""] = await drawOrderOf(set, 2);
		const noDraftList: Step[] = [
			bashStepOf("ls /app"),
			doneStep,
			doneStep,
			doneStep,
		];
		await using sandbox = await sandboxOf({
			[nameOf(set.commit, frozenId)]: draftStepListOf(goodDraft),
			[nameOf(set.commit, unwrittenId)]: noDraftList,
		});
		const directory = join(place.path, "format");
		const run = await runWriter({
			set,
			client: clientFileOf(sandbox),
			directory,
			size: 2,
		});
		assert.equal(run.status, 1);
		assert.ok(
			errorLineOf(run).startsWith("error.format.record.unwritten"),
			run.stderr,
		);
		const frozen = taskList.find((task) => task.id === frozenId);
		assert.ok(frozen !== undefined);
		assertFrozen(directory, { task: frozen, draft: goodDraft });
		assert.equal(
			existsSync(join(taskDirectoryOf(directory, unwrittenId), "task.md")),
			false,
		);
		const record = writingRecordOf(directory, unwrittenId);
		assert.equal(record.digest, undefined);
		assert.deepEqual(
			record.writing.map((writing) => [writing.result, writing.error]),
			Array(3).fill(["refused", "error.format.draft.missing"]),
		);
	});

	test("edge case: a frozen record that changed by one byte ends the writer before any work, and the writer writes nothing", async () => {
		using place = new PlainDirectory();
		const directory = join(place.path, "format");
		const id = "fixture-changed";
		const taskDirectory = taskDirectoryOf(directory, id);
		mkdirSync(taskDirectory, { recursive: true });
		const text = [
			"---",
			"version: 1",
			'name: "000000000001"',
			"label:",
			"  worker: coder",
			"verification:",
			"  - test -f README.md",
			"---",
			"",
			"## Requirement",
			"",
			statement,
			"",
			"## Criterion",
			"",
			goodDraft.criterion,
			"",
		].join("\n");
		writeFileSync(join(taskDirectory, "task.md"), text);
		writeFileSync(
			join(taskDirectory, "writing.json"),
			`${JSON.stringify({
				version: 1,
				scenario: id,
				digest: digestOf(text),
				model: writerModel,
				revision: "unknown",
				writing: [{ result: "frozen", started_at: 1, ended_at: 2 }],
			})}\n`,
		);
		writeFileSync(join(taskDirectory, "task.md"), text.replace("sum", "Sum"));
		const tree = treeOf(directory);
		const run = await runWriter({
			set: {
				root: join(place.path, "missing"),
				commit: "1".repeat(40),
				imageFile: join(place.path, "missing.json"),
			},
			client: writeJson(
				join(place.path, "client.json"),
				JSON.parse(configOf({ network: "kanthord-none", fake: "none" })),
			),
			directory,
			size: 1,
		});
		assert.equal(run.status, 1);
		assert.ok(
			errorLineOf(run).startsWith("error.format.record.changed"),
			run.stderr,
		);
		assert.ok(run.stderr.includes(id), run.stderr);
		assert.deepEqual(treeOf(directory), tree);
		assert.equal(
			readFileSync(join(taskDirectory, "task.md"), "utf8").includes("Sum"),
			true,
		);
	});
});
