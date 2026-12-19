import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { buildImage } from "./support/agent.ts";
import { bashStepOf, doneStep } from "./support/client.ts";
import { clientFileOf, errorLineOf } from "./support/evaluation.ts";
import {
	type HarborEdit,
	type HarborTask,
	harborTaskOf,
	statement,
} from "./support/harbor.ts";
import { keepFailedSandbox, type Step, sandboxOf } from "./support/sandbox.ts";
import { PlainDirectory } from "./support/scenario.ts";
import { requestListOf, toolResultOf } from "./support/transcript.ts";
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
	referencePathOf,
	removeWriterImage,
	revisionName,
	runWriter,
	runWriterWithNoSet,
	sectionOf,
	signalStep,
	taskDirectoryOf,
	taskTextOf,
	treeOf,
	unappliedChange,
	writerModel,
	writingRecordOf,
} from "./support/writer.ts";

interface RefusedCase {
	code: string;
	firstStepList: (task: HarborTask) => Step[];
}

interface UnwritableCase {
	name: string;
	task: HarborTask;
	reference?: string;
	error: string;
}

interface BrokenRecordCase {
	message: string;
	digest?: string;
	writing: Record<string, unknown>[];
}

const agentErrorCode = "error.agent.provider.failed";
const frozenWriting = { result: "frozen", started_at: 1, ended_at: 2 };
const refusedWriting = {
	result: "refused",
	error: "error.format.draft.missing",
	started_at: 1,
	ended_at: 2,
};

const madeTaskList: HarborTask[] = [];
const droppedCommand = "test -f nothing.txt";
const limitCommand =
	"cat /sys/fs/cgroup/memory.max /sys/fs/cgroup/memory.swap.max /sys/fs/cgroup/cpu.max";
const taskLimitText = JSON.stringify("536870912\n0\n100000 100000").slice(
	1,
	-1,
);

const madeTaskListOf = async (
	directory: string,
	count: number,
): Promise<HarborTask[]> => {
	const taskList = await makeWriterTaskList(directory, count);
	madeTaskList.push(...taskList);
	return taskList;
};

const madeTaskOf = async (
	directory: string,
	edit: HarborEdit,
): Promise<HarborTask> => {
	const task = await harborTaskOf(directory, edit);
	madeTaskList.push(task);
	return task;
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
				verification: [droppedCommand, `${droppedCommand} # again`],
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
	{
		code: "error.format.writing.failed",
		firstStepList: () => [bashStepOf("ls /app"), { status: 400 }],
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

	test("happy case: the writer freezes the record of one task with the name and the label from code, the requirement of F0, and the criterion and the aligned commands of the model, with the memory and the CPUs of the task, and a second run starts no container and changes no file", async () => {
		using place = new PlainDirectory();
		const [task] = await madeTaskListOf(place.path, 1);
		assert.ok(task !== undefined);
		const set = makeWriterSet(place.path, {
			taskList: [task],
			digitTask: task,
		});
		const name = nameOf(set.commit, task.id);
		assert.match(name, /^[0-9]{12}$/);
		await using sandbox = await sandboxOf([
			bashStepOf(limitCommand),
			...draftStepListOf(goodDraft),
		]);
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
		assert.equal(promptList.length, 4);
		const limit = JSON.stringify(
			toolResultOf(requestListOf(sandbox).at(-1), "toolu_1") ?? null,
		);
		assert.ok(limit.includes(taskLimitText), limit);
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
		assert.equal(promptListOf(sandbox).length, 4);
		assert.deepEqual(treeOf(directory), tree);
	});

	test("edge case: a writing that a tool call signals, a criterion with a level 2 heading, the task id, a verification whose every command fails with the reference change, a verification that passes at the position, no command, or an agent run that fails is refused, and the task is written again with the error of the agent on the standard error", async () => {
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
		assert.ok(run.stderr.includes(agentErrorCode), run.stderr);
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

	test("edge case: a command that fails with the reference change leaves the record, and the writing is frozen with the other commands", async () => {
		using place = new PlainDirectory();
		const [task] = await madeTaskListOf(place.path, 1);
		assert.ok(task !== undefined);
		const set = makeWriterSet(place.path, { taskList: [task] });
		await using sandbox = await sandboxOf(
			draftStepListOf({
				...goodDraft,
				verification: [keptCommand, droppedCommand, alignedCommand],
			}),
		);
		const directory = join(place.path, "format");
		const run = await runWriter({
			set,
			client: clientFileOf(sandbox),
			directory,
			size: 1,
		});
		assert.equal(run.status, 0, run.stderr);
		assertFrozen(directory, { task, draft: goodDraft });
		assert.deepEqual(
			writingRecordOf(directory, task.id).writing.map(
				(writing) => writing.result,
			),
			["frozen"],
		);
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
		const run = await runWriterWithNoSet(place.path, directory);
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

	test("edge case: a task whose image holds a changed file, or whose reference change does not apply, ends the writer before any writing, with no request and no file", async () => {
		using place = new PlainDirectory();
		const caseList: UnwritableCase[] = [
			{
				name: "changed",
				task: await madeTaskOf(place.path, {
					appLine: ["echo change >> README.md"],
				}),
				error:
					'error.format.repository.refused {"scenario":"<id>","code":"error.scenario.image.repository"}',
			},
			{
				name: "unapplied",
				task: await madeTaskOf(place.path, {}),
				reference: unappliedChange,
				error: "the reference change does not apply: error: ",
			},
		];
		await using sandbox = await sandboxOf(draftStepListOf(goodDraft));
		for (const item of caseList) {
			const set = makeWriterSet(join(place.path, item.name), {
				taskList: [item.task],
			});
			if (item.reference !== undefined) {
				writeFileSync(referencePathOf(set, item.task.id), item.reference);
			}
			const directory = join(place.path, item.name, "format");
			const run = await runWriter({
				set,
				client: clientFileOf(sandbox),
				directory,
				size: 1,
			});
			assert.equal(run.status, 1, item.name);
			assert.ok(
				run.stderr.includes(item.error.replace("<id>", item.task.id)),
				`${item.name}: ${run.stderr}`,
			);
			assert.equal(existsSync(directory), false, item.name);
		}
		assert.equal(promptListOf(sandbox).length, 0);
	});

	test("edge case: a writing.json with an error beside a frozen writing, a refused writing with no error, a digest with no frozen writing, a frozen writing with no digest, or a writing after a frozen one ends the writer before any work", async () => {
		using place = new PlainDirectory();
		const digest = digestOf("");
		const caseList: BrokenRecordCase[] = [
			{
				message: "error_without_refused",
				digest,
				writing: [{ ...frozenWriting, error: refusedWriting.error }],
			},
			{
				message: "error_without_refused",
				writing: [{ ...refusedWriting, error: undefined }],
			},
			{ message: "digest_without_frozen", digest, writing: [refusedWriting] },
			{ message: "digest_without_frozen", writing: [frozenWriting] },
			{
				message: "writing_after_frozen",
				digest,
				writing: [frozenWriting, refusedWriting],
			},
		];
		for (const [position, item] of caseList.entries()) {
			const directory = join(place.path, String(position), "format");
			const id = "fixture-broken";
			const taskDirectory = taskDirectoryOf(directory, id);
			mkdirSync(taskDirectory, { recursive: true });
			writeFileSync(join(taskDirectory, "task.md"), "");
			writeFileSync(
				join(taskDirectory, "writing.json"),
				`${JSON.stringify({
					version: 1,
					scenario: id,
					digest: item.digest,
					model: writerModel,
					revision: "unknown",
					writing: item.writing,
				})}\n`,
			);
			const tree = treeOf(directory);
			const run = await runWriterWithNoSet(
				join(place.path, String(position)),
				directory,
			);
			const label = `${position}: ${run.stderr}`;
			assert.equal(run.status, 1, label);
			assert.ok(run.stderr.includes(item.message), label);
			assert.deepEqual(treeOf(directory), tree, label);
		}
	});
});
