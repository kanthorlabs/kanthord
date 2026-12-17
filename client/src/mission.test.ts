import assert from "node:assert/strict";
import {
	chmodSync,
	type DisposableTempDir,
	mkdirSync,
	mkdtempDisposableSync,
	readdirSync,
	readFileSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { KanthordError } from "@kanthord/contracts/src/error.ts";
import { readDirectory } from "@kanthord/contracts/src/v1/directory.ts";
import type { Execution } from "@kanthord/contracts/src/v1/execution.ts";
import type { Selector } from "@kanthord/contracts/src/v1/label.ts";
import {
	type EvidenceFile,
	MissionErrorCode,
} from "@kanthord/contracts/src/v1/mission.ts";
import { FileMission } from "./mission.ts";
import { FileGiver } from "./mission-giver.ts";

interface Opened {
	directory: string;
	mission: FileMission;
	execution: Execution;
}

interface SelectorCase {
	selector: unknown;
	path: string[];
}

interface FileCase {
	pathname: string;
	text: string;
}

const taskId = "task_01M97XEYRA9D1B7D0JV2Y94541";
const workerId = "worker_01M97XEYRA9D1B7D0JV2Y94549";

const taskRecord = [
	"---",
	"version: 1",
	`id: ${taskId}`,
	"name: Task",
	"label:",
	"  worker: coder",
	"verification: []",
	"---",
	"",
	"## Requirement",
	"",
	"Write the files.",
	"",
	"## Criterion",
	"",
	"Each file is linked once.",
	"",
].join("\n");

const temporaryDirectory = (): DisposableTempDir =>
	mkdtempDisposableSync(join(tmpdir(), "kanthord-mission-"));

const openedOf = async (directory: string): Promise<Opened> => {
	const task = join(directory, "root", "task", taskId);
	mkdirSync(task, { recursive: true });
	writeFileSync(join(task, "record.md"), taskRecord);
	writeFileSync(
		join(task, "runtime.json"),
		`${JSON.stringify({ version: 1, status: 1, message: [] })}\n`,
	);
	const mission = new FileMission({
		root: join(directory, "root"),
		workerId,
		directory: join(directory, "client"),
	});
	await mission.acquire({ worker: "coder" });
	const execution = await mission.execution.open({
		taskId,
		platform: "container",
		model: "anthropic/claude-sonnet-4-6:off",
		revision: "unknown",
	});
	return { directory, mission, execution };
};

const add = async (opened: Opened, item: FileCase): Promise<void> => {
	const source = join(
		opened.directory,
		`source-${readdirSync(opened.directory).length}`,
	);
	writeFileSync(source, item.text);
	await opened.mission.evidence.add({
		executionId: opened.execution.id,
		name: item.pathname,
		file: { source, pathname: item.pathname },
	});
};

const fileOf = (opened: Opened, pathname: string): string =>
	readFileSync(
		join(
			opened.directory,
			"root",
			"task",
			taskId,
			"execution",
			opened.execution.id,
			"file",
			pathname,
		),
		"utf8",
	);

const isInputInvalid = (error: unknown, path: string[]): boolean =>
	error instanceof KanthordError &&
	error.code === MissionErrorCode.inputInvalid &&
	JSON.stringify(error.detail) === JSON.stringify({ path });

const addFrom = (opened: Opened, file: EvidenceFile): Promise<void> =>
	opened.mission.evidence.add({
		executionId: opened.execution.id,
		name: file.pathname,
		file,
	});

const evidenceCountOf = (opened: Opened): number =>
	readdirSync(
		join(
			opened.directory,
			"root",
			"task",
			taskId,
			"execution",
			opened.execution.id,
			"evidence",
		),
	).length;

test("happy case: each evidence keeps the file that it links", async () => {
	using temporary = temporaryDirectory();
	const opened = await openedOf(temporary.path);
	const caseList: FileCase[] = [
		{ pathname: "first.txt", text: "first\n" },
		{ pathname: "folder/second.txt", text: "second\n" },
	];
	for (const item of caseList) {
		await add(opened, item);
	}
	for (const item of caseList) {
		assert.equal(fileOf(opened, item.pathname), item.text);
	}
	assert.equal(evidenceCountOf(opened), caseList.length);
});

test("edge case: a pathname that an evidence of the execution already holds, below its file or above it, is refused with error.mission.input.invalid and the linked file stays", async () => {
	using temporary = temporaryDirectory();
	const opened = await openedOf(temporary.path);
	await add(opened, { pathname: "first.txt", text: "first\n" });
	await add(opened, { pathname: "folder/second.txt", text: "second\n" });
	for (const pathname of ["first.txt", "first.txt/inner.txt", "folder"]) {
		await assert.rejects(
			add(opened, { pathname, text: "other\n" }),
			(error: unknown) =>
				error instanceof KanthordError &&
				error.code === MissionErrorCode.inputInvalid &&
				JSON.stringify(error.detail) ===
					JSON.stringify({ path: ["file", "pathname"] }),
			pathname,
		);
	}
	assert.equal(fileOf(opened, "first.txt"), "first\n");
	assert.equal(fileOf(opened, "folder/second.txt"), "second\n");
	assert.equal(evidenceCountOf(opened), 2);
});

test("edge case: a pathname whose part names a held file or directory in another case or Unicode form is refused with error.mission.input.invalid on every machine, and the root stays valid", async () => {
	using temporary = temporaryDirectory();
	const opened = await openedOf(temporary.path);
	const heldList: FileCase[] = [
		{ pathname: "first.txt", text: "first\n" },
		{ pathname: "folder/second.txt", text: "second\n" },
		{ pathname: "\u00e9t\u00e9.txt", text: "summer\n" },
		{ pathname: "stra\u00dfe/first.txt", text: "street\n" },
	];
	for (const item of heldList) {
		await add(opened, item);
	}
	for (const pathname of [
		"First.txt",
		"FOLDER/third.txt",
		"Folder",
		"folder/Second.txt",
		"stra\u1e9ee/second.txt",
		"STRASSE/second.txt",
		"e\u0301te\u0301.txt",
		"\u00c9t\u00e9.txt",
	]) {
		await assert.rejects(
			add(opened, { pathname, text: "other\n" }),
			(error: unknown) => isInputInvalid(error, ["file", "pathname"]),
			pathname,
		);
	}
	await add(opened, { pathname: "folder/third.txt", text: "third\n" });
	for (const item of heldList) {
		assert.equal(fileOf(opened, item.pathname), item.text);
	}
	assert.equal(evidenceCountOf(opened), heldList.length + 1);
	assert.ok(await readDirectory(join(opened.directory, "root")));
});

test("edge case: a source that is missing or a directory, and a pathname with a part of 256 bytes, are refused with error.mission.input.invalid and leave no directory behind", async () => {
	using temporary = temporaryDirectory();
	const opened = await openedOf(temporary.path);
	const source = join(opened.directory, "source");
	writeFileSync(source, "text\n");
	const caseList = [
		{
			source: join(opened.directory, "missing"),
			pathname: "a.txt",
			path: ["file", "source"],
		},
		{ source: opened.directory, pathname: "b.txt", path: ["file", "source"] },
		{ source, pathname: "c".repeat(256), path: ["file", "pathname"] },
		{
			source,
			pathname: `${"d".repeat(256)}/e.txt`,
			path: ["file", "pathname"],
		},
		{
			source,
			pathname: `g/h/${"i".repeat(256)}`,
			path: ["file", "pathname"],
		},
	];
	for (const item of caseList) {
		await assert.rejects(
			addFrom(opened, { source: item.source, pathname: item.pathname }),
			(error: unknown) => isInputInvalid(error, item.path),
			item.pathname,
		);
	}
	await addFrom(opened, { source, pathname: "f".repeat(255) });
	await addFrom(opened, { source, pathname: "g" });
	assert.equal(evidenceCountOf(opened), 2);
});

test("edge case: close with no error refuses while a message of its execution waits, and close with an error keeps it as the evidence Undelivered message", async () => {
	using temporary = temporaryDirectory();
	const opened = await openedOf(temporary.path);
	const root = join(opened.directory, "root");
	const giver = new FileGiver({ root });
	const message = await giver.message.add({ taskId, text: "one more" });
	await assert.rejects(
		opened.mission.execution.close({ executionId: opened.execution.id }),
		(error: unknown) =>
			error instanceof KanthordError &&
			error.code === MissionErrorCode.messageWaiting &&
			JSON.stringify(error.detail) ===
				JSON.stringify({ execution: opened.execution.id }),
	);
	assert.ok(await readDirectory(root));
	const ended = await opened.mission.execution.close({
		executionId: opened.execution.id,
		error: new KanthordError("error.execution.task.paused"),
	});
	assert.equal(ended.evidence.length, 1);
	assert.equal(fileOf(opened, `message/${message.id}.txt`), "one more");
	const runtime = JSON.parse(
		readFileSync(join(root, "task", taskId, "runtime.json"), "utf8"),
	);
	assert.deepEqual(runtime.message, []);
	assert.ok(await readDirectory(root));
});

test("edge case: each method of the mission rejects a malformed input with error.mission.input.invalid, and acquire rejects a selector that breaks its schema", async () => {
	using temporary = temporaryDirectory();
	const opened = await openedOf(temporary.path);
	const caseList: SelectorCase[] = [
		{ selector: { "Bad Key!": "coder" }, path: ["Bad Key!"] },
		{ selector: { worker: 1 }, path: ["worker"] },
		{ selector: null, path: [] },
		{ selector: "coder", path: [] },
	];
	for (const item of caseList) {
		await assert.rejects(
			opened.mission.acquire(item.selector as Selector),
			(error) => isInputInvalid(error, item.path),
		);
	}
	const pendingList = [
		opened.mission.release(null as never),
		opened.mission.execution.open(null as never),
		opened.mission.execution.close(null as never),
		opened.mission.execution.heartbeat(null as never),
		opened.mission.evidence.add(null as never),
	];
	await Promise.all(
		pendingList.map((pending) =>
			assert.rejects(pending, (error) => isInputInvalid(error, [])),
		),
	);
});

test("edge case: close that cannot read the owner file of its task lock when it gives the lock returns the closed execution, reports the file and the reason on the standard error, and leaves the lock in place", async (t) => {
	using temporary = temporaryDirectory();
	const opened = await openedOf(temporary.path);
	const lock = join(opened.directory, "root", "task", taskId, ".lock");
	const owner = join(lock, "owner.json");
	const umask = process.umask(0o400);
	const written = t.mock.method(process.stderr, "write", () => true);
	const ended = await opened.mission.execution
		.close({ executionId: opened.execution.id })
		.finally(() => {
			written.mock.restore();
			process.umask(umask);
		});
	chmodSync(lock, 0o755);
	chmodSync(owner, 0o644);
	assert.notEqual(ended.ended_at, undefined);
	assert.deepEqual(
		written.mock.calls.map((call) => String(call.arguments[0])),
		[
			`${owner}: error.client.directory.invalid ${JSON.stringify({ reason: "EACCES" })}\n`,
		],
	);
	assert.equal(typeof JSON.parse(readFileSync(owner, "utf8")).token, "string");
});
