import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import {
	cpSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";
import {
	accept,
	acceptEach,
	address,
	applyChange,
	command,
	completedExecutionId,
	completedExecutionPath,
	contract,
	edit,
	editTask,
	exampleDirectory,
	fileLinkPrefix,
	idOf,
	pathListOf,
	pathOf,
	type Run,
	recordFile,
	refuseEach,
	repository,
	runtimeFile,
	runtimePathOf,
	setStatus,
	temporaryDirectory,
} from "./support/contract.ts";

const refuse = (result: Run, reason: RegExp): void => {
	assert.equal(result.status, 1, result.output);
	assert.match(result.output, reason);
};

const blockModule = join(repository, "e2e", "support", "block.ts");
const bulkDirectory = "bulk";
const bulkIdPrefix = "evidence_01M97XEYRDEXXFFW2QQC";
const bulkIdDigitCount = 6;
const smallEvidenceCount = 2000;
const evidenceCountRatio = 4;
const blockRatioLimit = 8;
const roundCount = 2;

const bulkIdOf = (position: number): string =>
	`${bulkIdPrefix}${String(position).padStart(bulkIdDigitCount, "0")}`;

const bulkRecordOf = (id: string, position: number): string =>
	[
		"---",
		"version: 1",
		`id: ${id}`,
		`execution_id: ${completedExecutionId}`,
		`name: Bulk ${position}`,
		`link: ${fileLinkPrefix}${bulkDirectory}/${position}.txt`,
		"---",
		"",
		"## Content",
		"",
	].join("\n");

const addBulkEvidence = (directory: string, count: number): void => {
	const executionDirectory = join(directory, completedExecutionPath);
	const idList = Array.from({ length: count }, (_item, position) =>
		bulkIdOf(position),
	);
	mkdirSync(join(executionDirectory, "file", bulkDirectory));
	idList.forEach((id, position) => {
		writeFileSync(
			join(executionDirectory, "file", bulkDirectory, `${position}.txt`),
			"",
		);
		mkdirSync(join(executionDirectory, "evidence", id));
		writeFileSync(
			join(executionDirectory, "evidence", id, recordFile),
			bulkRecordOf(id, position),
		);
	});
	edit({
		directory,
		path: `${completedExecutionPath}/${recordFile}`,
		from: "evidence:\n",
		to: `evidence:\n${idList.map((id) => `  - ${id}\n`).join("")}`,
	});
};

const measuredContract = (root: string, blockFile: string): Promise<Run> =>
	new Promise((settle) => {
		execFile(
			"node",
			["--import", blockModule, command, "validate", root],
			{
				encoding: "utf8",
				env: { ...process.env, KANTHORD_BLOCK_FILE: blockFile },
			},
			(error, stdout, stderr) => {
				const code = error === null ? 0 : error.code;
				settle({
					status: typeof code === "number" ? code : null,
					output: `${stdout}${stderr}`,
				});
			},
		);
	});

const longestBlockOf = async (count: number): Promise<number> => {
	using temporary = temporaryDirectory();
	const directory = temporary.path;
	const root = join(directory, "root");
	const blockFile = join(directory, "block");
	const blockList: number[] = [];
	cpSync(join(exampleDirectory, "completed"), root, { recursive: true });
	addBulkEvidence(root, count);
	for (let round = 0; round < roundCount; round += 1) {
		accept(await measuredContract(root, blockFile));
		blockList.push(Number(readFileSync(blockFile, "utf8")));
	}
	return Math.min(...blockList);
};

const isGitPosition = (position: string): Promise<boolean> =>
	new Promise((settle) => {
		execFile("git", ["check-ref-format", `refs/heads/${position}`], (error) => {
			settle(error === null);
		});
	});

describe("position of a repository binding", { concurrency: true }, () => {
	test("happy case: accepts a branch, a tag and a commit that git accepts", async () => {
		const positionList = ["main", "feature/x", "v1.0.0", "3f2a9c1"];
		assert.deepEqual(await Promise.all(positionList.map(isGitPosition)), [
			true,
			true,
			true,
			true,
		]);
		await acceptEach(
			"available",
			positionList.map((position) => ({
				name: `the position ${position}`,
				change: editTask(address, `'${address.replace("main", position)}'`),
			})),
		);
	});

	test("edge case: refuses each position that git check-ref-format refuses", async () => {
		const positionList = [
			"a..b",
			"x.lock",
			"a.lock/b",
			"a//b",
			"a/.b",
			".a",
			"a/",
			"a.",
			"a@{b",
			"a~1",
			"a^",
			"a:b",
			"a b",
			"a[b",
			"a*",
		];
		assert.deepEqual(
			(await Promise.all(positionList.map(isGitPosition))).filter(
				(isAccepted) => isAccepted,
			),
			[],
		);
		await refuseEach(
			"available",
			positionList.map((position) => ({
				name: `the position ${position}`,
				change: editTask(address, `'${address.replace("main", position)}'`),
				reason: /error\.task\.bindings\.malformed_position/,
			})),
		);
	});
});

describe("usage", { concurrency: true }, () => {
	test("happy case: prints the path of the new record file, and the status of each task with the outcome of each execution, with exit code 0", async () => {
		using temporary = temporaryDirectory();
		const directory = temporary.path;
		const created = await contract(["new", "task", directory]);
		assert.equal(created.status, 0, created.output);
		assert.match(created.output, /task\/task_\w+\/record\.md\n$/);

		const validated = await contract([
			"validate",
			join(exampleDirectory, "retried"),
		]);
		assert.equal(validated.status, 0, validated.output);
		assert.match(
			validated.output,
			/^The root follows the contract\.\ntask_\w+: completed\nexecution_\w+: blocked\nexecution_\w+: completed\n$/,
		);
	});

	test("edge case: answers a command line that it does not know with the usage text and exit code 2", async () => {
		const runList = await Promise.all([
			contract(["validate", "--json", join(exampleDirectory, "completed")]),
			contract(["validate", "-x"]),
			contract(["new", "task", "--force"]),
			contract(["remove", "x"]),
			contract([]),
		]);
		for (const run of runList) {
			assert.equal(run.status, 2, run.output);
			assert.match(run.output, /^Usage:/);
		}
	});
});

describe("new task", { concurrency: true }, () => {
	test("happy case: writes a pending task with empty sections, which follows the contract", async () => {
		using temporary = temporaryDirectory();
		const directory = temporary.path;
		const created = await contract(["new", "task", directory]);
		assert.equal(created.status, 0, created.output);
		const validated = await contract(["validate", directory]);
		accept(validated);
		assert.match(validated.output, /\ntask_\w+: pending\n$/);
	});

	test("edge case: writes the runtime file and leaves no other name, and the task is refused when it is not pending until both sections are filled", async () => {
		using temporary = temporaryDirectory();
		const directory = temporary.path;
		const created = await contract(["new", "task", directory]);
		assert.equal(created.status, 0, created.output);
		const id = idOf(pathOf(directory, "task"));
		assert.deepEqual(readdirSync(join(directory, "task")), [id]);
		assert.deepEqual(readdirSync(join(directory, "task", id)).sort(), [
			recordFile,
			runtimeFile,
		]);
		assert.equal(
			readFileSync(join(directory, runtimePathOf(directory)), "utf8"),
			'{\n\t"version": 1,\n\t"status": 0,\n\t"message": []\n}\n',
		);
		assert.doesNotMatch(
			readFileSync(join(directory, pathOf(directory, "task")), "utf8"),
			/status/,
		);
		applyChange(directory, setStatus("available"));
		refuse(
			await contract(["validate", directory]),
			/^task\/task_\w+\/record\.md: error\.task\.requirement\.empty \{"path":"requirement"\}\ntask\/task_\w+\/record\.md: error\.task\.criterion\.empty \{"path":"criterion"\}\n$/,
		);
		edit({
			directory,
			path: pathOf(directory, "task"),
			from: "## Requirement\n",
			to: "## Requirement\n\nDo it.\n",
		});
		refuse(
			await contract(["validate", directory]),
			/^task\/task_\w+\/record\.md: error\.task\.criterion\.empty \{"path":"criterion"\}\n$/,
		);
		applyChange(directory, setStatus("pending"));
		accept(await contract(["validate", directory]));
		edit({
			directory,
			path: pathOf(directory, "task"),
			from: "## Criterion\n",
			to: "## Criterion\n\nKeep it small.\n",
		});
		applyChange(directory, setStatus("available"));
		const validated = await contract(["validate", directory]);
		accept(validated);
		assert.match(validated.output, /\ntask_\w+: available\n$/);
	});

	test("edge case: adds a task to a root that holds one, and writes two tasks when two commands run at the same time", async () => {
		using temporary = temporaryDirectory();
		const directory = temporary.path;
		cpSync(join(exampleDirectory, "completed"), directory, {
			recursive: true,
		});
		const existing = pathOf(directory, "task");
		const created = await contract(["new", "task", directory]);
		assert.equal(created.status, 0, created.output);
		const added = pathListOf(directory, "task").filter(
			(path) => path !== existing,
		);
		assert.equal(added.length, 1);
		const validated = await contract(["validate", directory]);
		accept(validated);
		assert.match(
			validated.output,
			/task_\w+: completed\nexecution_\w+: completed\ntask_\w+: pending\n$/,
		);

		using concurrentTemporary = temporaryDirectory();
		const concurrentDirectory = concurrentTemporary.path;
		const runList = await Promise.all([
			contract(["new", "task", concurrentDirectory]),
			contract(["new", "task", concurrentDirectory]),
		]);
		assert.deepEqual(
			runList.map((run) => run.status),
			[0, 0],
		);
		assert.equal(readdirSync(join(concurrentDirectory, "task")).length, 2);
		assert.equal(pathListOf(concurrentDirectory, "task").length, 2);
	});

	test("edge case: refuses a root whose task table is a file or a symbolic link, and a root that is a file", async () => {
		using fileTemporary = temporaryDirectory();
		const fileDirectory = fileTemporary.path;
		writeFileSync(join(fileDirectory, "task"), "text");
		refuse(
			await contract(["new", "task", fileDirectory]),
			/^task: error\.directory\.task\.not_a_directory/,
		);

		using linkTemporary = temporaryDirectory();
		const linkDirectory = linkTemporary.path;
		mkdirSync(join(linkDirectory, "elsewhere"));
		symlinkSync(join(linkDirectory, "elsewhere"), join(linkDirectory, "task"));
		refuse(
			await contract(["new", "task", linkDirectory]),
			/^task: error\.directory\.task\.symbolic_link/,
		);
		assert.deepEqual(readdirSync(join(linkDirectory, "elsewhere")), []);

		using rootTemporary = temporaryDirectory();
		const rootDirectory = rootTemporary.path;
		writeFileSync(join(rootDirectory, "root"), "text");
		refuse(
			await contract(["new", "task", join(rootDirectory, "root")]),
			/^task: error\.directory\.task\.not_created \{"reason":"ENOTDIR"\}/,
		);
	});

	test("edge case: refuses a root that holds the task table under another case on every file system, and writes nothing", async () => {
		for (const name of ["TASK", "Task", "ta\u017fk", "tas\u212a"]) {
			using temporary = temporaryDirectory();
			const directory = temporary.path;
			mkdirSync(join(directory, name));
			refuse(
				await contract(["new", "task", directory]),
				/^task: error\.directory\.task\.not_created \{"reason":"EEXIST"\}\n$/,
			);
			assert.deepEqual(readdirSync(directory), [name]);
			assert.deepEqual(readdirSync(join(directory, name)), []);
		}
	});
});

describe("size of a root", () => {
	test("happy case: the longest block of the main thread grows in line with the evidence of one execution", async () => {
		const smallBlock = await longestBlockOf(smallEvidenceCount);
		const largeBlock = await longestBlockOf(
			smallEvidenceCount * evidenceCountRatio,
		);
		assert.ok(
			largeBlock < smallBlock * blockRatioLimit,
			`${evidenceCountRatio} times the evidence blocks ${largeBlock} ms against ${smallBlock} ms, more than ${blockRatioLimit} times`,
		);
	});
});
