import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import {
	cpSync,
	type DisposableTempDir,
	existsSync,
	mkdirSync,
	mkdtempDisposableSync,
	readdirSync,
	readFileSync,
	renameSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { describe, test } from "node:test";
import { ProcessLimit } from "./support/limit.ts";

interface Run {
	status: number | null;
	output: string;
}

interface EditParams {
	directory: string;
	path: string;
	from: string;
	to: string;
}

interface Replacement {
	from: string;
	to: string;
}

interface RecordEdit extends Replacement {
	table: string;
	position: number;
	file: string;
}

interface RuntimeWrite {
	runtime: string;
}

interface StatusWrite {
	status: StatusName;
}

interface ChangeStep {
	alter(directory: string): void;
}

type Change = RecordEdit | RuntimeWrite | StatusWrite | ChangeStep | Change[];

interface Refusal {
	name: string;
	change: Change;
	reason: RegExp;
}

interface Acceptance {
	name: string;
	change: Change;
	shown?: RegExp;
	hidden?: RegExp;
}

const repository = resolve(import.meta.dirname, "..");
const command = join(repository, "contracts", "src", "command.ts");
const exampleDirectory = join(repository, "contracts", "example");
const recordFile = "record.md";
const runtimeFile = "runtime.json";
const executionId = "execution_01M97XEYRE88BQE94WCW644Y64";
const completedExecutionId = "execution_01M97XEYRDEXXFFW2QQCVZ46F4";
const completedTaskId = "task_01M97XEYRDEXXFFW2QQCVZ46F3";
const completedExecutionPath = `task/${completedTaskId}/execution/${completedExecutionId}`;
const fileLinkPrefix = `file:///${completedExecutionPath}/file/`;
const outputLink = `${fileLinkPrefix}output.md`;
const oddName = "a b#c?d%e \u00e9.txt";
const taskIdLine = "id: task_01M97XEYRA9D1B7D0JV2Y94545";
const nameLine = "name: Add a health endpoint";
const endLine = "ended_at: 1765095240000\n";
const address = "git@github.com:kanthorlabs/example.git#main";
const githubRepositoryKeyText = "  github.repository: ";
const githubRepositoryLine = `${githubRepositoryKeyText}git@github.com:kanthorlabs/example.git`;
const annotationLine = '  issue: "12"';
const workerId = "worker_01M97XEYR9ZQ8N5M2J7H9XCVAB";
const verification =
	"verification:\n  - pnpm run check\n  - pnpm run test:health";
const acceptedOutput = /The root follows the contract/;
const statusByName = {
	discarded: -3,
	paused: -2,
	blocked: -1,
	pending: 0,
	available: 1,
	executing: 2,
	completed: 3,
};

type StatusName = keyof typeof statusByName;

const contract = (argumentList: string[]): Promise<Run> =>
	new Promise((settle) => {
		execFile(
			"node",
			[command, ...argumentList],
			{ encoding: "utf8" },
			(error, stdout, stderr) => {
				const code = error === null ? 0 : error.code;
				settle({
					status: typeof code === "number" ? code : null,
					output: `${stdout}${stderr}`,
				});
			},
		);
	});

const temporaryDirectory = (): DisposableTempDir =>
	mkdtempDisposableSync(join(tmpdir(), "kanthord-contract-"));

const validateLimit = new ProcessLimit();

const validateAfter = async (example: string, change: Change): Promise<Run> => {
	using _slot = await validateLimit.take();
	using temporary = temporaryDirectory();
	const directory = temporary.path;
	cpSync(join(exampleDirectory, example), directory, { recursive: true });
	applyChange(directory, change);
	return await contract(["validate", directory]);
};

const parentTableByTable: Record<string, string> = {
	execution: "task",
	evidence: "execution",
};

const lastPartOf = (path: string): string => path.split("/").at(-1) ?? "";

const recordNameListIn = (directory: string, tablePath: string): string[] => {
	const table = lastPartOf(tablePath);
	return existsSync(join(directory, tablePath))
		? readdirSync(join(directory, tablePath))
				.filter((name) => name.startsWith(`${table}_`))
				.map((name) => `${tablePath}/${name}`)
		: [];
};

const recordDirectoryListOf = (directory: string, table: string): string[] => {
	const parentTable = parentTableByTable[table];
	const tablePathList =
		parentTable === undefined
			? [table]
			: recordDirectoryListOf(directory, parentTable).map(
					(parent) => `${parent}/${table}`,
				);
	return tablePathList
		.flatMap((tablePath) => recordNameListIn(directory, tablePath))
		.sort((first, second) => (lastPartOf(first) < lastPartOf(second) ? -1 : 1));
};

const pathListOf = (directory: string, table: string): string[] =>
	recordDirectoryListOf(directory, table).map(
		(recordDirectory) => `${recordDirectory}/${recordFile}`,
	);

const pathOf = (directory: string, table: string): string => {
	const path = pathListOf(directory, table)[0];
	assert.ok(path, `no record of the table ${table}`);
	return path;
};

const evidencePathOf = (directory: string, position: number): string => {
	const path = pathListOf(directory, "evidence")[position];
	assert.ok(path, `no evidence at position ${position}`);
	return path;
};

const runtimePathOf = (directory: string): string =>
	join(dirname(pathOf(directory, "task")), runtimeFile);

const edit = (params: EditParams): void => {
	const file = join(params.directory, params.path);
	const text = readFileSync(file, "utf8");
	assert.ok(text.includes(params.from), `${params.path} holds ${params.from}`);
	writeFileSync(file, text.replace(params.from, params.to));
};

const editTask = (from: string, to: string): RecordEdit => ({
	table: "task",
	position: 0,
	file: recordFile,
	from,
	to,
});

const editRuntime = (from: string, to: string): RecordEdit => ({
	...editTask(from, to),
	file: runtimeFile,
});

const editExecution = (from: string, to: string): RecordEdit => ({
	...editTask(from, to),
	table: "execution",
});

const editEvidence = (position: number, change: Replacement): RecordEdit => ({
	table: "evidence",
	position,
	file: recordFile,
	...change,
});

const editRecord = (directory: string, recordEdit: RecordEdit): void => {
	const recordDirectory = recordDirectoryListOf(directory, recordEdit.table)[
		recordEdit.position
	];
	assert.ok(
		recordDirectory,
		`no record of the table ${recordEdit.table} at position ${recordEdit.position}`,
	);
	edit({
		directory,
		path: `${recordDirectory}/${recordEdit.file}`,
		from: recordEdit.from,
		to: recordEdit.to,
	});
};

const applyChange = (directory: string, change: Change): void => {
	if (Array.isArray(change)) {
		change.forEach((item) => {
			applyChange(directory, item);
		});
		return;
	}
	if ("alter" in change) {
		change.alter(directory);
		return;
	}
	if ("runtime" in change) {
		writeFileSync(join(directory, runtimePathOf(directory)), change.runtime);
		return;
	}
	if ("status" in change) {
		writeStatus(directory, change.status);
		return;
	}
	editRecord(directory, change);
};

const listOf = (...changeList: Change[]): Change => changeList;

const writeRuntime = (runtime: string): RuntimeWrite => ({ runtime });

const leaseStatusNameList: StatusName[] = ["executing", "paused"];
const visibleAt = 1765101600000;
const workerIdPrefix = "worker_id: ";

const lastWorkerIdOf = (directory: string): string => {
	const taskId = idOf(pathOf(directory, "task"));
	const executionPathList = pathListOf(directory, "execution");
	const line = executionPathList
		.map((path) => readFileSync(join(directory, path), "utf8"))
		.filter((record) => record.includes(`\ntask_id: ${taskId}\n`))
		.flatMap((record) => record.split("\n"))
		.filter((item) => item.startsWith(workerIdPrefix))
		.at(-1);
	return line?.slice(workerIdPrefix.length) ?? workerId;
};

const runtimeTextOf = (
	name: StatusName,
	lease: Record<string, unknown>,
): string =>
	JSON.stringify({
		version: 1,
		status: statusByName[name],
		...(leaseStatusNameList.includes(name) ? lease : {}),
		message: [],
	});

const setStatus = (name: StatusName): StatusWrite => ({ status: name });

const writeStatus = (directory: string, name: StatusName): void => {
	writeFileSync(
		join(directory, runtimePathOf(directory)),
		runtimeTextOf(name, {
			worker_id: lastWorkerIdOf(directory),
			visible_at: visibleAt,
		}),
	);
};

const otherId = (id: string): string =>
	`${id.slice(0, -1)}${id.endsWith("0") ? "1" : "0"}`;

const idOf = (path: string): string =>
	path
		.split("/")
		.filter((part) => part !== recordFile)
		.at(-1) ?? "";

const refuse = (result: Run, reason: RegExp): void => {
	assert.equal(result.status, 1, result.output);
	assert.match(result.output, reason);
};

const accept = (result: Run): void => {
	assert.equal(result.status, 0, result.output);
	assert.match(result.output, acceptedOutput);
};

const refuseEach = async (
	example: string,
	refusalList: Refusal[],
): Promise<void> => {
	const failureList = await Promise.all(
		refusalList.map(async (refusal) => {
			const result = await validateAfter(example, refusal.change);
			const isRefused =
				result.status === 1 && refusal.reason.test(result.output);
			return isRefused ? [] : [`${refusal.name}: ${result.output}`];
		}),
	);
	assert.deepEqual(failureList.flat(), []);
};

const acceptEach = async (
	example: string,
	acceptanceList: Acceptance[],
): Promise<void> => {
	const failureList = await Promise.all(
		acceptanceList.map(async (acceptance) => {
			const result = await validateAfter(example, acceptance.change);
			const isAccepted =
				result.status === 0 &&
				acceptedOutput.test(result.output) &&
				(acceptance.shown?.test(result.output) ?? true) &&
				!(acceptance.hidden?.test(result.output) ?? false);
			return isAccepted ? [] : [`${acceptance.name}: ${result.output}`];
		}),
	);
	assert.deepEqual(failureList.flat(), []);
};

const tableDirectoryOf = (directory: string, table: string): string =>
	table === "execution"
		? join(directory, "task", completedTaskId, "execution")
		: join(directory, completedExecutionPath, "evidence");

const fileDirectoryOf = (directory: string): string =>
	join(directory, completedExecutionPath, "file");

const outputFileOf = (directory: string): string =>
	join(fileDirectoryOf(directory), "output.md");

const taskDirectoryOf = (directory: string): string =>
	join(directory, dirname(pathOf(directory, "task")));

const keep: Change = [];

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

describe("validate a task", { concurrency: true }, () => {
	test("happy case: accepts each example", async () => {
		await Promise.all(
			readdirSync(exampleDirectory).map(async (example) => {
				accept(await validateAfter(example, keep));
			}),
		);
	});

	test("edge case: accepts a heading inside a section that is not the heading of a section", async () => {
		await acceptEach("available", [
			{
				name: "inside a fenced code block",
				change: editTask(
					"## Criterion",
					"```\n## Not a section\n```\n\n## Criterion",
				),
			},
			{
				name: "inside a fence of another character",
				change: editTask(
					"## Criterion",
					"~~~\n```\n## Not a section\n~~~\n\n## Criterion",
				),
			},
			{
				name: "a level 1 heading inside a section",
				change: editTask("## Criterion", "# Note\n\nText.\n\n## Criterion"),
			},
			{
				name: "inside a block quote",
				change: editTask("## Criterion", "> ## Quoted\n\n## Criterion"),
			},
		]);
	});

	test("edge case: accepts each value at the limit of the schema", async () => {
		await acceptEach("available", [
			{
				name: "a status of the error side",
				change: editRuntime('"status": 1', '"status": -3'),
				shown: /task_\w+: discarded\n$/,
			},
			{
				name: "an empty verification list",
				change: editTask(verification, "verification: []"),
			},
			{
				name: "a code fence in the last section that the end of the file closes",
				change: editTask(
					"keep their behaviour.",
					"keep their behaviour.\n\n```\nlet a = 1;",
				),
			},
			{
				name: "a label prefix of 253 characters",
				change: editTask(
					"  worker: coder",
					`  ${"a".repeat(253)}/worker: coder`,
				),
			},
			{
				name: "a label key with a prefix",
				change: editTask("  worker: coder", "  kanthord.io/worker: coder"),
			},
			{
				name: "an empty label value",
				change: editTask("  worker: coder", '  tier: ""'),
			},
			{
				name: "a label value with a dash, an underscore and a dot",
				change: editTask(
					"  worker: coder",
					"  app.kubernetes.io/name: my-app_1.0",
				),
			},
			...[
				"https://github.com/kanthorlabs/example.git#v1.0.0",
				"ssh://git@github.com/kanthorlabs/example.git#3f2a9c1",
				"file:///srv/git/example.git#main",
			].map((accepted) => ({
				name: `the repository binding ${accepted}`,
				change: editTask(address, accepted),
			})),
		]);
	});

	test("edge case: accepts a record after it removed what carries no meaning", async () => {
		await acceptEach("available", [
			...[pathOf, runtimePathOf].flatMap((fileOf) => [
				{
					name: `a byte order mark at the start of the file, with ${fileOf.name}`,
					change: {
						alter: (directory: string) => {
							const file = join(directory, fileOf(directory, "task"));
							writeFileSync(file, `\uFEFF${readFileSync(file, "utf8")}`);
						},
					},
				},
				{
					name: `a file with CRLF line endings, with ${fileOf.name}`,
					change: {
						alter: (directory: string) => {
							const file = join(directory, fileOf(directory, "task"));
							writeFileSync(
								file,
								readFileSync(file, "utf8").replaceAll("\n", "\r\n"),
							);
						},
					},
				},
			]),
			{
				name: "a status in another form of the same integer",
				change: editRuntime('"status": 1', '"status": 1.0'),
				shown: /task_\w+: available\n$/,
			},
			{
				name: "a runtime file on one line",
				change: writeRuntime('{"version": 1, "status": 1, "message": []}'),
			},
			{
				name: "a runtime file with the status before the version",
				change: writeRuntime('{ "message": [], "status": 1, "version": 1 }\n'),
			},
			{
				name: "an external with a query",
				change: editTask(
					"https://github.com/kanthorlabs/example/issues/12",
					"https://github.com/kanthorlabs/example/issues?q=is%3Aopen",
				),
			},
			{
				name: "a section heading with spaces before it and after it",
				change: editTask("## Criterion", "  ## Criterion  "),
			},
			{
				name: "a section heading with a closing sequence",
				change: editTask("## Criterion", "##  Criterion ##"),
			},
			{
				name: "a name with spaces around it",
				change: editTask(nameLine, "name: '  Add a health endpoint  '"),
			},
			{
				name: "a command with a space at the end",
				change: editTask("  - pnpm run check", "  - 'pnpm run check '"),
			},
			{
				name: "an external with spaces around it",
				change: editTask(
					"https://github.com/kanthorlabs/example/issues/12",
					"' https://github.com/kanthorlabs/example/issues/12 '",
				),
			},
			{
				name: "a repository binding with spaces around it",
				change: editTask(address, `' ${address} '`),
			},
			{
				name: "a github.repository in the form ssh:// with no .git",
				change: editTask(
					githubRepositoryLine,
					`${githubRepositoryKeyText}ssh://git@github.com/kanthorlabs/example`,
				),
			},
			{
				name: "an annotation of a key with a prefix and a value of 200 characters",
				change: editTask(
					annotationLine,
					`  kanthord.io/alias: '${"a".repeat(200)}'`,
				),
			},
			{
				name: "an id with a space after it",
				change: editTask(taskIdLine, `id: '${taskIdLine.slice(4)} '`),
			},
		]);
	});

	test("edge case: refuses a record file that breaks the format", async () => {
		await refuseEach("available", [
			{
				name: "an id that differs from the name of the record directory",
				change: {
					alter: (directory: string) => {
						const id = idOf(pathOf(directory, "task"));
						renameSync(
							join(directory, "task", id),
							join(directory, "task", otherId(id)),
						);
					},
				},
				reason:
					/task\/task_\w+\/record\.md: error\.task\.id\.directory_name_mismatch/,
			},
			{
				name: "a carriage return with no line feed after it",
				change: editTask(
					"The endpoint needs no token.",
					"The endpoint\rneeds no token.",
				),
				reason:
					/task\/task_\w+\/record\.md: error\.task\.file\.carriage_return/,
			},
			{
				name: "a key that appears twice",
				change: editTask(nameLine, `${nameLine}\n${nameLine}`),
				reason:
					/task\/task_\w+\/record\.md: error\.task\.frontmatter\.malformed \{"reason":"Map keys must be unique/,
			},
			{
				name: "a missing section",
				change: editTask("## Criterion", "Criterion"),
				reason:
					/task\/task_\w+\/record\.md: error\.task\.criterion\.missing_section/,
			},
			{
				name: "an unknown section",
				change: editTask("## Criterion", "## Note\n\nText.\n\n## Criterion"),
				reason:
					/task\/task_\w+\/record\.md: error\.task\.section\.unknown \{"heading":"Note"\}/,
			},
			{
				name: "a section out of order",
				change: {
					alter: (directory: string) => {
						applyChange(directory, editTask("## Requirement", "## Swap"));
						applyChange(directory, editTask("## Criterion", "## Requirement"));
						applyChange(directory, editTask("## Swap", "## Criterion"));
					},
				},
				reason:
					/task\/task_\w+\/record\.md: error\.task\.section\.out_of_order/,
			},
			{
				name: "text before the first section",
				change: editTask("## Requirement", "Some text.\n\n## Requirement"),
				reason:
					/task\/task_\w+\/record\.md: error\.task\.body\.text_before_section/,
			},
			{
				name: "a NUL character in a section",
				change: editTask(
					"The endpoint needs no token.",
					"The endpoint\u0000needs no token.",
				),
				reason: /task\/task_\w+\/record\.md: error\.task\.file\.null_character/,
			},
			{
				name: "a code fence that is not closed before the next section",
				change: editTask("## Criterion", "```\nlet a = 1;\n\n## Criterion"),
				reason:
					/task\/task_\w+\/record\.md: error\.task\.criterion\.missing_section\n.*task\/task_\w+\/record\.md: error\.task\.requirement\.unclosed_block/,
			},
			{
				name: "a section heading that is inline code",
				change: editTask("## Criterion", "## `Criterion`"),
				reason:
					/task\/task_\w+\/record\.md: error\.task\.section\.malformed_heading \{"heading":"Criterion"\}/,
			},
			{
				name: "a section heading in the setext form",
				change: editTask("## Criterion", "Criterion\n---"),
				reason:
					/task\/task_\w+\/record\.md: error\.task\.section\.malformed_heading \{"heading":"Criterion"\}/,
			},
		]);
	});

	test("edge case: accepts a root with a name that the layout ignores, and with an empty table", async () => {
		await acceptEach("available", [
			{
				name: "a file and a directory in the root that the layout does not know",
				change: {
					alter: (directory: string) => {
						writeFileSync(join(directory, "note.txt"), "text");
						mkdirSync(join(directory, "cache", "task_1"), { recursive: true });
					},
				},
			},
			{
				name: "a record directory under a name that starts with a dot",
				change: {
					alter: (directory: string) => {
						mkdirSync(
							join(directory, "task", ".task_01M97XEYRA9D1B7D0JV2Y94546"),
						);
					},
				},
			},
			{
				name: "a file in a table directory whose name starts with a dot",
				change: {
					alter: (directory: string) => {
						writeFileSync(join(directory, "task", ".DS_Store"), "text");
					},
				},
			},
			{
				name: "a file in a record directory whose name starts with a dot",
				change: {
					alter: (directory: string) => {
						const recordDirectory = dirname(pathOf(directory, "task"));
						writeFileSync(
							join(directory, recordDirectory, `.${recordFile}.tmp`),
							"text",
						);
						writeFileSync(
							join(directory, recordDirectory, `.${runtimeFile}.tmp`),
							"text",
						);
					},
				},
			},
			{
				name: "an execution table and an evidence table with no record",
				change: {
					alter: (directory: string) => {
						mkdirSync(join(directory, "execution"));
						mkdirSync(join(directory, "evidence"));
					},
				},
				shown: /task_\w+: available\n$/,
			},
		]);
	});

	test("edge case: refuses a root that breaks the layout", async () => {
		await refuseEach("available", [
			{
				name: "no task table",
				change: {
					alter: (directory: string) => {
						rmSync(join(directory, "task"), { recursive: true });
					},
				},
				reason: /^task: error\.directory\.task\.missing\n$/,
			},
			{
				name: "a task table with no task",
				change: {
					alter: (directory: string) => {
						rmSync(taskDirectoryOf(directory), { recursive: true });
					},
				},
				reason: /^task: error\.directory\.task\.missing\n$/,
			},
			{
				name: "a task table that is a file",
				change: {
					alter: (directory: string) => {
						rmSync(join(directory, "task"), { recursive: true });
						writeFileSync(join(directory, "task"), "text");
					},
				},
				reason: /^task: error\.directory\.task\.not_a_directory\n$/,
			},
			{
				name: "a task table that is a symbolic link",
				change: {
					alter: (directory: string) => {
						renameSync(join(directory, "task"), join(directory, "elsewhere"));
						symlinkSync(join(directory, "elsewhere"), join(directory, "task"));
					},
				},
				reason: /^task: error\.directory\.task\.symbolic_link\n$/,
			},
			{
				name: "a task table whose name is in another case",
				change: {
					alter: (directory: string) => {
						renameSync(join(directory, "task"), join(directory, "task.tmp"));
						renameSync(join(directory, "task.tmp"), join(directory, "TASK"));
					},
				},
				reason: /^task: error\.directory\.task\.missing\n$/,
			},
			{
				name: "a record file and a runtime file whose names are in another case",
				change: {
					alter: (directory: string) => {
						const recordDirectory = taskDirectoryOf(directory);
						for (const [from, to] of [
							[recordFile, "RECORD.md"],
							[runtimeFile, "RUNTIME.json"],
						]) {
							renameSync(
								join(recordDirectory, from),
								join(recordDirectory, "x"),
							);
							renameSync(join(recordDirectory, "x"), join(recordDirectory, to));
						}
					},
				},
				reason:
					/^task\/task_\w+\/RECORD\.md: error\.directory\.record\.unknown_name\ntask\/task_\w+\/RUNTIME\.json: error\.directory\.record\.unknown_name\ntask\/task_\w+\/record\.md: error\.directory\.record\.missing\ntask\/task_\w+\/runtime\.json: error\.directory\.runtime\.missing\n$/,
			},
			{
				name: "a name in the task table that holds a line feed",
				change: {
					alter: (directory: string) => {
						writeFileSync(
							join(directory, "task", "note\ntask_x: available"),
							"text",
						);
					},
				},
				reason:
					/^task\/note\\u000atask_x: available: error\.directory\.task\.unknown_name\n$/,
			},
			{
				name: "a file in the task table",
				change: {
					alter: (directory: string) => {
						writeFileSync(join(directory, "task", "note.txt"), "text");
					},
				},
				reason: /task\/note\.txt: error\.directory\.task\.unknown_name/,
			},
			{
				name: "a record directory of another table in the task table",
				change: {
					alter: (directory: string) => {
						mkdirSync(join(directory, "task", executionId));
					},
				},
				reason: /task\/execution_\w+: error\.directory\.task\.unknown_name/,
			},
			{
				name: "a record directory that is a file",
				change: {
					alter: (directory: string) => {
						const recordDirectory = taskDirectoryOf(directory);
						rmSync(recordDirectory, { recursive: true });
						writeFileSync(recordDirectory, "text");
					},
				},
				reason: /task\/task_\w+: error\.directory\.record\.not_a_directory/,
			},
			{
				name: "a record directory that is a symbolic link",
				change: {
					alter: (directory: string) => {
						const recordDirectory = taskDirectoryOf(directory);
						renameSync(recordDirectory, join(directory, "elsewhere"));
						symlinkSync(join(directory, "elsewhere"), recordDirectory);
					},
				},
				reason: /task\/task_\w+: error\.directory\.record\.symbolic_link/,
			},
			{
				name: "a name in a record directory that the layout does not hold",
				change: {
					alter: (directory: string) => {
						writeFileSync(join(taskDirectoryOf(directory), "note.txt"), "x");
						mkdirSync(join(taskDirectoryOf(directory), "file"));
					},
				},
				reason:
					/task\/task_\w+\/file: error\.directory\.record\.unknown_name\ntask\/task_\w+\/note\.txt: error\.directory\.record\.unknown_name/,
			},
			{
				name: "a record directory with no record file",
				change: {
					alter: (directory: string) => {
						rmSync(join(directory, pathOf(directory, "task")));
					},
				},
				reason: /task\/task_\w+\/record\.md: error\.directory\.record\.missing/,
			},
			{
				name: "a record file that is a directory",
				change: {
					alter: (directory: string) => {
						const path = join(directory, pathOf(directory, "task"));
						rmSync(path);
						mkdirSync(path);
					},
				},
				reason:
					/task\/task_\w+\/record\.md: error\.directory\.record\.not_a_file/,
			},
			{
				name: "a record file that is a symbolic link",
				change: {
					alter: (directory: string) => {
						const path = join(directory, pathOf(directory, "task"));
						renameSync(path, join(directory, "elsewhere.md"));
						symlinkSync(join(directory, "elsewhere.md"), path);
					},
				},
				reason:
					/task\/task_\w+\/record\.md: error\.directory\.record\.not_a_file/,
			},
			{
				name: "a task with no runtime file",
				change: {
					alter: (directory: string) => {
						rmSync(join(directory, runtimePathOf(directory)));
					},
				},
				reason:
					/task\/task_\w+\/runtime\.json: error\.directory\.runtime\.missing/,
			},
			{
				name: "a runtime file that is a directory",
				change: {
					alter: (directory: string) => {
						const path = join(directory, runtimePathOf(directory));
						rmSync(path);
						mkdirSync(path);
					},
				},
				reason:
					/task\/task_\w+\/runtime\.json: error\.directory\.runtime\.not_a_file/,
			},
		]);
	});

	test("edge case: refuses a runtime file that breaks the format", async () => {
		const runtimeFilePattern = "task/task_\\w+/runtime\\.json";
		const reasonByText = {
			"": "error\\.task\\.runtime\\.malformed",
			"status: 1": "error\\.task\\.runtime\\.malformed",
			"[1]": "error\\.task\\.runtime\\.malformed",
			"1": "error\\.task\\.runtime\\.malformed",
			'{"version": 1, "status": 1, "message": [],}':
				"error\\.task\\.runtime\\.malformed",
			'{"version": 1, "status": 1, "message": [], "status": 3}':
				'error\\.task\\.runtime\\.malformed \\{"reason":"Map keys must be unique"\\}',
			'{"version": 1, "message": []}': "error\\.task\\.status\\.missing",
			'{"version": 1, "status": 1}':
				'error\\.task\\.message\\.missing \\{"path":"message"\\}\n$',
			'{"version": 1, "status": 1, "message": null}':
				'error\\.task\\.message\\.empty \\{"path":"message"\\}\n$',
			'{"version": 1, "status": 1, "message": {}}':
				'error\\.task\\.message\\.invalid_type \\{"path":"message"\\}\n$',
			'{"version": 1, "status": null, "message": []}':
				"error\\.task\\.status\\.unknown_value",
			'{"version": 1, "status": 4, "message": []}':
				"error\\.task\\.status\\.unknown_value",
			'{"version": 1, "status": 0.5, "message": []}':
				"error\\.task\\.status\\.unknown_value",
			'{"version": 1, "status": "1", "message": []}':
				"error\\.task\\.status\\.unknown_value",
			'{"version": 1, "status": "available", "message": []}':
				"error\\.task\\.status\\.unknown_value",
			'{"version": 2, "status": 1, "message": []}':
				"error\\.task\\.version\\.unsupported",
			'{"status": 1, "message": []}': "error\\.task\\.version\\.unsupported",
			'{"version": 1, "status": 1, "message": [], "lease": 1}':
				'error\\.task\\.column\\.unknown \\{"column":"lease"\\}',
			'{"version": 1, "status": 1, "message": [], "id": "task_01M97XEYRA9D1B7D0JV2Y94545"}':
				'error\\.task\\.column\\.unknown \\{"column":"id"\\}',
			'{"version": 1, "status": 1, "message": [], "__proto__": 1}':
				'error\\.task\\.column\\.unknown \\{"column":"__proto__"\\}',
			'{"version": 1, "status": 1, "message": [], "a\u0085b": 1}':
				'error\\.task\\.column\\.unknown \\{"column":"a\\\\u0085b"\\}\n$',
			'{"a\u2028b": x}':
				"error\\.task\\.runtime\\.malformed [^\\u2028]*\\\\u2028b",
		};
		await refuseEach(
			"available",
			Object.entries(reasonByText).map(([text, reason]) => ({
				name: `the runtime file ${JSON.stringify(text)}`,
				change: writeRuntime(text),
				reason: new RegExp(`^${runtimeFilePattern}: ${reason}`),
			})),
		);
	});

	test("edge case: refuses a column that breaks the schema", async () => {
		await refuseEach("available", [
			{
				name: "an id of another entity",
				change: editTask("id: task_", "id: job_"),
				reason:
					/task\/task_\w+\/record\.md: error\.task\.id\.malformed_pattern/,
			},
			...[
				"task_01m981gb8re1mzat152cfpm7zz",
				"task_01M981GB8RE1MZAT152CFPM7ZI",
				"task_01M981GB8RE1MZAT152CFPM7Z",
				"task_81M981GB8RE1MZAT152CFPM7ZZ",
				"task_01M981GB8RE1MZAT152CFPM7ZZZ",
				"task01M981GB8RE1MZAT152CFPM7ZZ",
				"01M981GB8RE1MZAT152CFPM7ZZ",
			].map((id) => ({
				name: `the id ${id}`,
				change: editTask(taskIdLine, `id: ${id}`),
				reason:
					/task\/task_\w+\/record\.md: error\.task\.id\.malformed_pattern/,
			})),
			{
				name: "an unknown column",
				change: editTask(nameLine, `${nameLine}\npriority: 1`),
				reason:
					/task\/task_\w+\/record\.md: error\.task\.column\.unknown \{"column":"priority"\}/,
			},
			{
				name: "a missing column",
				change: editTask("name: Add a health endpoint\n", ""),
				reason: /task\/task_\w+\/record\.md: error\.task\.name\.missing/,
			},
			{
				name: "a column of the wrong type",
				change: editTask(nameLine, "name: 12"),
				reason: /task\/task_\w+\/record\.md: error\.task\.name\.invalid_type/,
			},
			{
				name: "the status in the record file",
				change: editTask(nameLine, `${nameLine}\nstatus: 1`),
				reason:
					/task\/task_\w+\/record\.md: error\.task\.column\.unknown \{"column":"status"\}/,
			},
			{
				name: "another version",
				change: editTask("version: 1", "version: 2"),
				reason: /task\/task_\w+\/record\.md: error\.task\.version\.unsupported/,
			},
			{
				name: "the same command twice",
				change: editTask("  - pnpm run test:health", "  - pnpm run check"),
				reason:
					/task\/task_\w+\/record\.md: error\.task\.verification\.duplicated_command/,
			},
			{
				name: "a name of one space",
				change: editTask(nameLine, "name: ' '"),
				reason: /task\/task_\w+\/record\.md: error\.task\.name\.too_small/,
			},
			{
				name: "a name with a carriage return",
				change: editTask(nameLine, 'name: "a\\rb"'),
				reason:
					/task\/task_\w+\/record\.md: error\.task\.name\.not_single_line/,
			},
			{
				name: "a name with a tab",
				change: editTask(nameLine, 'name: "a\\tb"'),
				reason:
					/task\/task_\w+\/record\.md: error\.task\.name\.control_character/,
			},
			{
				name: "a name with a C1 control character",
				change: editTask(nameLine, 'name: "a\\x9bb"'),
				reason:
					/task\/task_\w+\/record\.md: error\.task\.name\.control_character/,
			},
			{
				name: "the same command twice, one of them with a space at the end",
				change: editTask("  - pnpm run test:health", "  - 'pnpm run check '"),
				reason:
					/task\/task_\w+\/record\.md: error\.task\.verification\.duplicated_command/,
			},
			{
				name: "an external with a user name and a password",
				change: editTask(
					"https://github.com/kanthorlabs/example/issues/12",
					"https://user:secret@jira.example.com/browse/K-1",
				),
				reason:
					/task\/task_\w+\/record\.md: error\.task\.externals\.credential_in_url \{"path":"externals.github.issue"\}/,
			},
			{
				name: "an external with a password after an empty host",
				change: editTask(
					"https://github.com/kanthorlabs/example/issues/12",
					"https:///user:secret@jira.example.com/browse/K-1",
				),
				reason:
					/task\/task_\w+\/record\.md: error\.task\.externals\.not_web_url/,
			},
			{
				name: "an external with no slash after the protocol",
				change: editTask(
					"https://github.com/kanthorlabs/example/issues/12",
					"'https:example.com'",
				),
				reason:
					/task\/task_\w+\/record\.md: error\.task\.externals\.not_web_url/,
			},
			...[
				"https://github.com/kanthorlabs/example",
				"git@github.com:kanthorlabs/example/extra.git",
				"git@gitlab.com:kanthorlabs/example.git",
				"git@github.com:kanthorlabs/..",
			].map((value) => ({
				name: `the github.repository ${value}`,
				change: editTask(
					githubRepositoryLine,
					`${githubRepositoryKeyText}${value}`,
				),
				reason:
					/task\/task_\w+\/record\.md: error\.task\.externals\.malformed_github_repository \{"path":"externals.github.repository"\}/,
			})),
			{
				name: "a github.repository with a token",
				change: editTask(
					githubRepositoryLine,
					`${githubRepositoryKeyText}https://ghp_token@github.com/kanthorlabs/example.git`,
				),
				reason:
					/task\/task_\w+\/record\.md: error\.task\.externals\.credential_in_url \{"path":"externals.github.repository"\}/,
			},
			{
				name: "an annotation value on two lines",
				change: editTask(annotationLine, '  issue: "1\\n2"'),
				reason:
					/task\/task_\w+\/record\.md: error\.task\.annotation\.not_single_line \{"path":"annotation.issue"\}/,
			},
			{
				name: "an empty annotation value",
				change: editTask(annotationLine, '  issue: " "'),
				reason:
					/task\/task_\w+\/record\.md: error\.task\.annotation\.too_small \{"path":"annotation.issue"\}/,
			},
			{
				name: "an annotation key that starts with a dash",
				change: editTask(annotationLine, '  -issue: "12"'),
				reason:
					/task\/task_\w+\/record\.md: error\.task\.annotation\.malformed_key/,
			},
			{
				name: "an external key that is __proto__",
				change: editTask("  github.issue: ", "  __proto__: "),
				reason:
					/task\/task_\w+\/record\.md: error\.task\.externals\.malformed_key \{"path":"externals.__proto__"\}/,
			},
			{
				name: "an external that is not an http or https URL",
				change: editTask(
					"https://github.com/kanthorlabs/example/issues/12",
					"javascript:alert(1)",
				),
				reason:
					/task\/task_\w+\/record\.md: error\.task\.externals\.not_web_url \{"path":"externals.github.issue"\}/,
			},
		]);
	});

	test("edge case: refuses a label outside the syntax of Kubernetes", async () => {
		const keyReason =
			/task\/task_\w+\/record\.md: error\.task\.label\.malformed_key/;
		const valueReason =
			/task\/task_\w+\/record\.md: error\.task\.label\.malformed_value \{"path":"label.worker"\}/;
		await refuseEach("available", [
			...[
				"co der: x",
				"-worker: x",
				"a/b/c: x",
				"__proto__: x",
				`${"a".repeat(254)}/worker: coder`,
			].map((line) => ({
				name: `the label ${line}`,
				change: editTask("  worker: coder", `  ${line}`),
				reason: keyReason,
			})),
			...["co der", "coder-", "x".repeat(64)].map((value) => ({
				name: `the label value ${value}`,
				change: editTask("worker: coder", `worker: ${value}`),
				reason: valueReason,
			})),
		]);
	});

	test("edge case: refuses a binding outside the supported forms", async () => {
		const addressListByReason = {
			missing_position: ["git@github.com:kanthorlabs/example.git"],
			unsupported_protocol: [
				"http://github.com/kanthorlabs/example.git#main",
				"git://github.com/kanthorlabs/example.git#main",
				"ext::sh#main",
				"fd::17#main",
			],
			malformed: [
				"FILE:///srv/git/example.git#main",
				"SSH://git@github.com/kanthorlabs/example.git#main",
				"HTTPS://github.com/kanthorlabs/example.git#main",
				"File:///srv/git/example.git#main",
				"ext::sh -c id#main",
				"--upload-pack=touch /tmp/x#main",
				"-oProxyCommand=id:repo#main",
				"https://a.invalid\\@b.invalid/example.git#main",
			],
			credential_in_address: [
				"https://user:secret@github.com/kanthorlabs/example.git#main",
				"https://token@github.com/kanthorlabs/example.git#main",
				"ssh://git:secret@github.com/kanthorlabs/example.git#main",
				"ssh://git:@github.com/kanthorlabs/example.git#main",
			],
			query_in_address: [
				"https://github.com/kanthorlabs/example.git?x=1#main",
				"https://github.com/kanthorlabs/example.git?#main",
			],
			malformed_host: [
				"file://host/srv/git/example.git#main",
				"ssh://-oProxyCommand=id/example.git#main",
				"ssh://-x@github.com/kanthorlabs/example.git#main",
				"git@-oProxyCommand=id:example.git#main",
				"https://-oproxy.example/kanthorlabs/example.git#main",
				"https://GitHub.com/kanthorlabs/example.git#main",
				"git@GitHub.com:kanthorlabs/example.git#main",
				"ssh://git@GitHub.com/kanthorlabs/example.git#main",
				"https://github.com:443/kanthorlabs/example.git#main",
				"ssh://git@github.com:/kanthorlabs/example.git#main",
			],
			malformed_path: [
				"https://github.com/#main",
				"git@github.com:#main",
				"https://github.com/kanthorlabs/../example.git#main",
				"https://github.com/kanthorlabs/./example.git#main",
				"https://github.com/kanthorlabs/%2e%2e/example.git#main",
				"git@github.com:kanthorlabs/../example.git#main",
			],
			malformed_position: [
				"",
				"-main",
				"a..b",
				"a b",
				"a~1",
				"a^",
				"a:b",
				"x.lock",
				"a/",
				"a//b",
				"a/.b",
				".a",
				"a.lock/b",
			].map((position) => `git@github.com:kanthorlabs/example.git#${position}`),
		};
		await refuseEach("available", [
			{
				name: "an unknown binding kind",
				change: editTask("  repository: ", "  storage: "),
				reason:
					/task\/task_\w+\/record\.md: error\.task\.bindings\.unknown_key \{"path":"bindings","key":"storage"\}/,
			},
			...Object.entries(addressListByReason).flatMap(([reason, refusedList]) =>
				refusedList.map((refused) => ({
					name: `the repository binding ${refused}`,
					change: editTask(address, `'${refused}'`),
					reason: new RegExp(
						`task/task_\\w+/record\\.md: error\\.task\\.bindings\\.${reason} \\{"path":"bindings.repository"\\}`,
					),
				})),
			),
		]);
	});
});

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

const running: Change = listOf(
	editExecution(endLine, ""),
	setStatus("executing"),
);

describe("validate an execution", { concurrency: true }, () => {
	test("happy case: accepts an execution with its evidence and shows its outcome", async () => {
		const result = await validateAfter("completed", keep);
		accept(result);
		assert.match(
			result.output,
			/task_\w+: completed\nexecution_\w+: completed\n$/,
		);
	});

	test("edge case: accepts a link to a file with an unusual name, and a link to the web or to an object store", async () => {
		await acceptEach("completed", [
			{
				name: "a file whose name starts with two dots",
				change: {
					alter: (directory: string) => {
						renameSync(
							outputFileOf(directory),
							join(fileDirectoryOf(directory), "..output.md"),
						);
						applyChange(
							directory,
							editEvidence(2, {
								from: outputLink,
								to: `${fileLinkPrefix}..output.md`,
							}),
						);
					},
				},
			},
			{
				name: "a file in a directory under the file directory",
				change: {
					alter: (directory: string) => {
						mkdirSync(join(fileDirectoryOf(directory), "log"));
						renameSync(
							outputFileOf(directory),
							join(fileDirectoryOf(directory), "log", "output.md"),
						);
						applyChange(
							directory,
							editEvidence(2, {
								from: outputLink,
								to: `${fileLinkPrefix}log/output.md`,
							}),
						);
					},
				},
			},
			{
				name: "a URL",
				change: {
					alter: (directory: string) => {
						rmSync(outputFileOf(directory));
						applyChange(
							directory,
							editEvidence(2, {
								from: outputLink,
								to: "https://example.com/output.md",
							}),
						);
					},
				},
			},
			{
				name: "a file whose name holds a space, a hash, a question mark, a percent sign and a letter outside ASCII, with each of them encoded in the link",
				change: {
					alter: (directory: string) => {
						renameSync(
							outputFileOf(directory),
							join(fileDirectoryOf(directory), oddName),
						);
						applyChange(
							directory,
							editEvidence(2, {
								from: outputLink,
								to: `${fileLinkPrefix}${encodeURIComponent(oddName)}`,
							}),
						);
					},
				},
			},
			...[
				"http://example.com/output.md",
				"s3://bucket/output.md",
				"s3://bucket/run/2026/output.md?versionId=3",
				"r2://bucket/run/output.md",
			].map((link) => ({
				name: `the link ${link}`,
				change: {
					alter: (directory: string) => {
						rmSync(outputFileOf(directory));
						applyChange(
							directory,
							editEvidence(2, { from: outputLink, to: link }),
						);
					},
				},
			})),
			{
				name: "a URL and no file directory",
				change: {
					alter: (directory: string) => {
						rmSync(fileDirectoryOf(directory), { recursive: true });
						applyChange(directory, [
							editEvidence(0, {
								from: `link: ${fileLinkPrefix}verification/1.txt\n`,
								to: "",
							}),
							editEvidence(1, {
								from: `link: ${fileLinkPrefix}verification/2.txt\n`,
								to: "",
							}),
							editEvidence(2, {
								from: outputLink,
								to: "https://example.com/output.md",
							}),
						]);
					},
				},
			},
		]);
	});

	test("edge case: accepts a root that the worker still writes, and a command that printed nothing", async () => {
		await acceptEach("completed", [
			{
				name: "an evidence that the running execution does not list yet",
				change: {
					alter: (directory: string) => {
						const id = idOf(evidencePathOf(directory, 2));
						applyChange(directory, running);
						applyChange(directory, editExecution(`  - ${id}\n`, ""));
					},
				},
				shown: /task_\w+: executing\nexecution_\w+: running\n$/,
			},
			{
				name: "a file that the running execution wrote and no evidence links yet",
				change: {
					alter: (directory: string) => {
						applyChange(directory, running);
						writeFileSync(
							join(fileDirectoryOf(directory), "build.log"),
							"text",
						);
					},
				},
				shown: /execution_\w+: running/,
			},
			{
				name: "a name that starts with a dot, in the execution table, in the evidence table and in a record directory",
				change: {
					alter: (directory: string) => {
						mkdirSync(
							join(
								directory,
								"task",
								completedTaskId,
								"execution",
								`.${executionId}`,
							),
						);
						mkdirSync(
							join(
								directory,
								completedExecutionPath,
								"evidence",
								".evidence_draft",
							),
						);
						writeFileSync(
							join(directory, completedExecutionPath, ".record.md"),
							"text",
						);
					},
				},
				shown: /execution_\w+: completed/,
			},
			{
				name: "a verification evidence with no content and no link",
				change: {
					alter: (directory: string) => {
						rmSync(join(fileDirectoryOf(directory), "verification", "1.txt"));
						applyChange(
							directory,
							editEvidence(0, {
								from: `link: ${fileLinkPrefix}verification/1.txt\n`,
								to: "",
							}),
						);
					},
				},
				shown: /execution_\w+: completed/,
			},
		]);
	});

	test("edge case: refuses an execution record and a file of an execution that break the contract", async () => {
		await refuseEach("completed", [
			{
				name: "an execution that runs and holds an error",
				change: {
					alter: (directory: string) => {
						applyChange(directory, editExecution(endLine, ""));
						applyChange(
							directory,
							editExecution("## Error", "## Error\n\nboom"),
						);
					},
				},
				reason:
					/execution\/execution_\w+\/record\.md: error\.execution\.error\.without_ended_at/,
			},
			{
				name: "an execution with no worker id",
				change: editExecution(`worker_id: ${workerId}\n`, ""),
				reason:
					/execution\/execution_\w+\/record\.md: error\.execution\.worker_id\.missing \{"path":"worker_id"\}/,
			},
			...[
				workerId.replace("worker_", "agent_"),
				"worker_1",
				`${workerId}0`,
				"''",
			].map((value) => ({
				name: `a worker id ${value}`,
				change: editExecution(`worker_id: ${workerId}`, `worker_id: ${value}`),
				reason:
					/execution\/execution_\w+\/record\.md: error\.execution\.worker_id\.malformed_pattern \{"path":"worker_id"\}/,
			})),
			{
				name: "an execution with no platform",
				change: editExecution("platform: container\n", ""),
				reason:
					/execution\/execution_\w+\/record\.md: error\.execution\.platform\.missing \{"path":"platform"\}/,
			},
			...["host", "Container", "''", "1"].map((value) => ({
				name: `a platform ${value}`,
				change: editExecution("platform: container", `platform: ${value}`),
				reason:
					/execution\/execution_\w+\/record\.md: error\.execution\.platform\.(unknown_value|invalid_type) \{"path":"platform"\}/,
			})),
			{
				name: "an exit code of 256",
				change: editEvidence(0, { from: "exit_code: 0", to: "exit_code: 256" }),
				reason:
					/evidence\/evidence_\w+\/record\.md: error\.evidence\.verification\.too_big \{"path":"verification.exit_code"\}/,
			},
			{
				name: "an evidence list that is not in the order of the ids",
				change: {
					alter: (directory: string) => {
						const first = idOf(evidencePathOf(directory, 0));
						const second = idOf(evidencePathOf(directory, 1));
						applyChange(
							directory,
							editExecution(
								`  - ${first}\n  - ${second}\n`,
								`  - ${second}\n  - ${first}\n`,
							),
						);
					},
				},
				reason:
					/execution\/execution_\w+\/record\.md: error\.execution\.evidence\.out_of_order/,
			},
			...["execution", "evidence"].flatMap((table) => [
				{
					name: `the ${table} table that is a file`,
					change: {
						alter: (directory: string) => {
							rmSync(tableDirectoryOf(directory, table), { recursive: true });
							writeFileSync(tableDirectoryOf(directory, table), "text");
						},
					},
					reason: new RegExp(
						`${table}: error\\.directory\\.${table}\\.not_a_directory`,
					),
				},
				{
					name: `the ${table} table that is a symbolic link`,
					change: {
						alter: (directory: string) => {
							renameSync(
								tableDirectoryOf(directory, table),
								join(directory, "elsewhere"),
							);
							symlinkSync(
								join(directory, "elsewhere"),
								tableDirectoryOf(directory, table),
							);
						},
					},
					reason: new RegExp(
						`${table}: error\\.directory\\.${table}\\.symbolic_link`,
					),
				},
				{
					name: `a file in the ${table} table that is no record directory`,
					change: {
						alter: (directory: string) => {
							writeFileSync(
								join(tableDirectoryOf(directory, table), "note.txt"),
								"text",
							);
						},
					},
					reason: new RegExp(
						`${table}/note\\.txt: error\\.directory\\.${table}\\.unknown_name`,
					),
				},
				{
					name: `a record directory of the ${table} table that is a file`,
					change: {
						alter: (directory: string) => {
							writeFileSync(
								join(tableDirectoryOf(directory, table), `${table}_note`),
								"text",
							);
						},
					},
					reason: new RegExp(
						`${table}/${table}_note: error\\.directory\\.record\\.not_a_directory`,
					),
				},
			]),
			{
				name: "an execution table whose name is in another case",
				change: {
					alter: (directory: string) => {
						const table = tableDirectoryOf(directory, "execution");
						renameSync(table, `${table}.tmp`);
						renameSync(`${table}.tmp`, join(dirname(table), "Execution"));
					},
				},
				reason:
					/task\/task_\w+\/Execution: error\.directory\.record\.unknown_name/,
			},
			{
				name: "a file directory whose name is in another case",
				change: {
					alter: (directory: string) => {
						const path = fileDirectoryOf(directory);
						renameSync(path, `${path}.tmp`);
						renameSync(`${path}.tmp`, join(dirname(path), "FILE"));
					},
				},
				reason:
					/^task\/task_\w+\/execution\/execution_\w+\/FILE: error\.directory\.record\.unknown_name\ntask\/task_\w+\/execution\/execution_\w+\/evidence\/evidence_\w+\/record\.md: error\.evidence\.link\.missing_file/,
			},
			{
				name: "a named pipe under the file directory",
				change: {
					alter: (directory: string) => {
						execFileSync("mkfifo", [join(fileDirectoryOf(directory), "pipe")]);
					},
				},
				reason:
					/^task\/task_\w+\/execution\/execution_\w+\/file\/pipe: error\.directory\.file\.not_a_file\n$/,
			},
			{
				name: "a file of an ended execution whose name holds a line feed and that no evidence links",
				change: {
					alter: (directory: string) => {
						writeFileSync(join(fileDirectoryOf(directory), "a\nb.log"), "text");
					},
				},
				reason:
					/^task\/task_\w+\/execution\/execution_\w+\/file\/a\\u000ab\.log: error\.directory\.file\.unlinked\n$/,
			},
			{
				name: "a file directory that is a file",
				change: {
					alter: (directory: string) => {
						rmSync(fileDirectoryOf(directory), { recursive: true });
						writeFileSync(fileDirectoryOf(directory), "text");
					},
				},
				reason:
					/execution\/execution_\w+\/file: error\.directory\.file\.not_a_directory/,
			},
			{
				name: "a file directory in the record directory of an evidence",
				change: {
					alter: (directory: string) => {
						mkdirSync(
							join(directory, dirname(evidencePathOf(directory, 0)), "file"),
						);
					},
				},
				reason:
					/evidence\/evidence_\w+\/file: error\.directory\.record\.unknown_name/,
			},
			{
				name: "a runtime file in the record directory of an execution",
				change: {
					alter: (directory: string) => {
						writeFileSync(
							join(directory, completedExecutionPath, runtimeFile),
							'{"version": 1, "status": 3, "message": []}',
						);
					},
				},
				reason:
					/execution\/execution_\w+\/runtime\.json: error\.directory\.record\.unknown_name/,
			},
			{
				name: "a file of an ended execution that no evidence links",
				change: {
					alter: (directory: string) => {
						writeFileSync(
							join(fileDirectoryOf(directory), "build.log"),
							"text",
						);
					},
				},
				reason:
					/execution\/execution_\w+\/file\/build\.log: error\.directory\.file\.unlinked/,
			},
			{
				name: "a file of an ended execution whose name starts with a dot and that no evidence links",
				change: {
					alter: (directory: string) => {
						writeFileSync(join(fileDirectoryOf(directory), ".env"), "text");
					},
				},
				reason:
					/execution\/execution_\w+\/file\/\.env: error\.directory\.file\.unlinked/,
			},
			{
				name: "a file of an execution outside its file directory",
				change: {
					alter: (directory: string) => {
						applyChange(directory, running);
						writeFileSync(
							join(directory, completedExecutionPath, "build.log"),
							"x",
						);
					},
				},
				reason:
					/execution\/execution_\w+\/build\.log: error\.directory\.record\.unknown_name/,
			},
			{
				name: "a symbolic link under the file directory that no evidence links",
				change: {
					alter: (directory: string) => {
						symlinkSync("/etc/hosts", join(fileDirectoryOf(directory), "leak"));
					},
				},
				reason:
					/execution\/execution_\w+\/file\/leak: error\.directory\.file\.symbolic_link/,
			},
			{
				name: "an execution whose task id names another task than the directory that holds it",
				change: {
					alter: (directory: string) => {
						const id = idOf(pathOf(directory, "task"));
						applyChange(
							directory,
							editExecution(`task_id: ${id}`, `task_id: ${otherId(id)}`),
						);
					},
				},
				reason:
					/execution\/execution_\w+\/record\.md: error\.execution\.task_id\.directory_mismatch/,
			},
			{
				name: "an id that differs from the name of the record directory",
				change: {
					alter: (directory: string) => {
						renameSync(
							join(directory, completedExecutionPath),
							join(
								directory,
								"task",
								completedTaskId,
								"execution",
								otherId(completedExecutionId),
							),
						);
					},
				},
				reason:
					/execution\/execution_\w+\/record\.md: error\.execution\.id\.directory_name_mismatch/,
			},
			{
				name: "an end before the start",
				change: editExecution(
					"ended_at: 1765095240000",
					"ended_at: 1765000000000",
				),
				reason:
					/execution\/execution_\w+\/record\.md: error\.execution\.ended_at\.before_started_at/,
			},
			{
				name: "a missing error section",
				change: editExecution("## Error", ""),
				reason:
					/execution\/execution_\w+\/record\.md: error\.execution\.error\.missing_section/,
			},
			{
				name: "a record directory with no record file",
				change: {
					alter: (directory: string) => {
						mkdirSync(
							join(
								directory,
								"task",
								completedTaskId,
								"execution",
								otherId(completedExecutionId),
							),
						);
					},
				},
				reason:
					/execution\/execution_01M97XEYRDEXXFFW2QQCVZ46F0\/record\.md: error\.directory\.record\.missing/,
			},
			{
				name: "a record file that is a directory",
				change: {
					alter: (directory: string) => {
						mkdirSync(
							join(
								directory,
								"task",
								completedTaskId,
								"execution",
								otherId(completedExecutionId),
								recordFile,
							),
							{ recursive: true },
						);
					},
				},
				reason:
					/execution\/execution_01M97XEYRDEXXFFW2QQCVZ46F0\/record\.md: error\.directory\.record\.not_a_file/,
			},
		]);
	});

	test("edge case: refuses an evidence that does not belong to its execution", async () => {
		await refuseEach("completed", [
			{
				name: "an evidence id with no record",
				change: {
					alter: (directory: string) => {
						const id = idOf(pathOf(directory, "evidence"));
						applyChange(
							directory,
							editExecution(`  - ${id}\n`, `  - ${otherId(id)}\n`),
						);
					},
				},
				reason:
					/execution\/execution_\w+\/record\.md: error\.execution\.evidence\.missing_record/,
			},
			{
				name: "an evidence that the execution does not list",
				change: {
					alter: (directory: string) => {
						const id = idOf(evidencePathOf(directory, 2));
						applyChange(directory, editExecution(`  - ${id}\n`, ""));
					},
				},
				reason:
					/execution\/execution_\w+\/record\.md: error\.execution\.evidence\.unlisted/,
			},
			{
				name: "an evidence id that the execution lists twice",
				change: {
					alter: (directory: string) => {
						const id = idOf(pathOf(directory, "evidence"));
						applyChange(
							directory,
							editExecution(`  - ${id}\n`, `  - ${id}\n  - ${id}\n`),
						);
					},
				},
				reason:
					/execution\/execution_\w+\/record\.md: error\.execution\.evidence\.duplicated_id/,
			},
			{
				name: "an evidence whose execution id names another execution than the directory that holds it",
				change: {
					alter: (directory: string) => {
						const id = idOf(pathOf(directory, "execution"));
						rmSync(join(fileDirectoryOf(directory), "verification", "1.txt"));
						applyChange(directory, [
							editEvidence(0, {
								from: `link: ${fileLinkPrefix}verification/1.txt\n`,
								to: "",
							}),
							editEvidence(0, {
								from: `execution_id: ${id}`,
								to: `execution_id: ${otherId(id)}`,
							}),
						]);
					},
				},
				reason:
					/evidence\/evidence_\w+\/record\.md: error\.evidence\.execution_id\.directory_mismatch/,
			},
			{
				name: "an evidence in the directory of an execution with no record file",
				change: {
					alter: (directory: string) => {
						rmSync(join(directory, completedExecutionPath, recordFile));
					},
				},
				reason:
					/execution\/execution_\w+\/record\.md: error\.directory\.record\.missing/,
			},
			{
				name: "a verification of a command that the task does not hold",
				change: editEvidence(0, {
					from: "command: pnpm run check",
					to: "command: make",
				}),
				reason:
					/evidence\/evidence_\w+\/record\.md: error\.evidence\.verification\.unknown_command/,
			},
			{
				name: "two verifications of one command in one execution",
				change: {
					alter: (directory: string) => {
						const id = idOf(pathOf(directory, "evidence"));
						const copyId = otherId(idOf(evidencePathOf(directory, 2)));
						const source = dirname(pathOf(directory, "evidence"));
						const target = join(dirname(source), copyId);
						cpSync(join(directory, source), join(directory, target), {
							recursive: true,
						});
						edit({
							directory,
							path: `${target}/${recordFile}`,
							from: id,
							to: copyId,
						});
						applyChange(
							directory,
							editExecution("evidence:\n", `evidence:\n  - ${copyId}\n`),
						);
					},
				},
				reason:
					/evidence\/evidence_\w+\/record\.md: error\.evidence\.verification\.duplicated_command/,
			},
		]);
	});

	test("edge case: refuses an evidence whose link or content breaks the contract", async () => {
		const linkReason =
			/evidence\/evidence_\w+\/record\.md: error\.evidence\.link\.malformed_pattern/;
		const outsideReason =
			/evidence\/evidence_\w+\/record\.md: error\.evidence\.link\.outside_file_directory/;
		const symbolicLinkReason =
			/evidence\/evidence_\w+\/record\.md: error\.evidence\.link\.symbolic_link/;
		await refuseEach("completed", [
			{
				name: "no link and an empty content",
				change: editEvidence(2, { from: `link: ${outputLink}\n`, to: "" }),
				reason:
					/evidence\/evidence_\w+\/record\.md: error\.evidence\.content\.missing_without_link/,
			},
			{
				name: "a link to a file that does not exist",
				change: editEvidence(2, {
					from: outputLink,
					to: `${fileLinkPrefix}missing.jsonl`,
				}),
				reason:
					/evidence\/evidence_\w+\/record\.md: error\.evidence\.link\.missing_file/,
			},
			{
				name: "a link of a running execution that differs from the name of its file in the case of a letter",
				change: [
					running,
					editEvidence(2, {
						from: outputLink,
						to: `${fileLinkPrefix}OUTPUT.md`,
					}),
				],
				reason:
					/evidence\/evidence_\w+\/record\.md: error\.evidence\.link\.missing_file/,
			},
			{
				name: "a link of a running execution that differs from the name of its file in the Unicode form of a letter",
				change: [
					running,
					{
						alter: (directory: string) => {
							renameSync(
								outputFileOf(directory),
								join(fileDirectoryOf(directory), "caf\u00e9.jsonl"),
							);
						},
					},
					editEvidence(2, {
						from: outputLink,
						to: `${fileLinkPrefix}${encodeURIComponent("cafe\u0301.jsonl")}`,
					}),
				],
				reason:
					/evidence\/evidence_\w+\/record\.md: error\.evidence\.link\.missing_file/,
			},
			{
				name: "a link to a directory",
				change: {
					alter: (directory: string) => {
						mkdirSync(join(fileDirectoryOf(directory), "log"));
						applyChange(
							directory,
							editEvidence(2, {
								from: outputLink,
								to: `${fileLinkPrefix}log`,
							}),
						);
					},
				},
				reason:
					/evidence\/evidence_\w+\/record\.md: error\.evidence\.link\.missing_file/,
			},
			...[
				`${fileLinkPrefix}../../../task/secret`,
				`${fileLinkPrefix}door/../output.md`,
				`${fileLinkPrefix}%2e%2e/record.md`,
				`file:///execution/${completedExecutionId}/file/output.md`,
				`file:///${completedExecutionPath}/file`,
				`file:///${completedExecutionPath}/record.md`,
				`file:///${completedExecutionPath}/output.md`,
				`file:///task/${otherId(completedTaskId)}/execution/${completedExecutionId}/file/output.md`,
				`file:///file/${completedExecutionId}/output.md`,
				"file:///file/output.md",
				"file:///output.md",
				"file:///etc/hosts",
				`file:///evidence/${completedExecutionId}/file/output.md`,
			].map((link) => ({
				name: `the link ${link}`,
				change: editEvidence(2, { from: outputLink, to: link }),
				reason: outsideReason,
			})),
			...[
				"ftp://example.com/output.md",
				"javascript:alert(1)",
				"https:///user:secret@example.com/output.md",
				`${outputLink}/`,
				`${fileLinkPrefix}/output.md`,
				`${completedExecutionPath}/file/output.md`,
				`/${completedExecutionPath}/file/output.md`,
				`file://${completedExecutionPath}/file/output.md`,
				`file://localhost/${completedExecutionPath}/file/output.md`,
				`file:/${completedExecutionPath}/file/output.md`,
				`FILE:///${completedExecutionPath}/file/output.md`,
				`${fileLinkPrefix}%6Futput.md`,
				`${fileLinkPrefix}log%2Foutput.md`,
				`${fileLinkPrefix}output.md%00`,
				`${fileLinkPrefix}%ZZ.jsonl`,
				`'${fileLinkPrefix}a b.jsonl'`,
				`${outputLink}?x=1`,
				"s3://bucket",
				"s3://bucket/",
				"s3:///output.md",
				"S3://bucket/output.md",
				"r2://",
				"gs://bucket/output.md",
			].map((link) => ({
				name: `the link ${link}`,
				change: editEvidence(2, { from: outputLink, to: link }),
				reason: linkReason,
			})),
			...["s3", "r2"].map((scheme) => ({
				name: `a ${scheme} link with a key and a secret before the bucket`,
				change: editEvidence(2, {
					from: outputLink,
					to: `${scheme}://${["key", "secret"].join(":")}@bucket/output.md`,
				}),
				reason:
					/evidence\/evidence_\w+\/record\.md: error\.evidence\.link\.credential_in_url/,
			})),
			{
				name: "a link with a user name and a password",
				change: editEvidence(2, {
					from: outputLink,
					to: "https://user:secret@example.com/output.md",
				}),
				reason:
					/evidence\/evidence_\w+\/record\.md: error\.evidence\.link\.credential_in_url/,
			},
			{
				name: "a link of 5000 characters",
				change: editEvidence(2, {
					from: outputLink,
					to: `${fileLinkPrefix}${"a".repeat(5000)}`,
				}),
				reason:
					/evidence\/evidence_\w+\/record\.md: error\.evidence\.link\.missing_file/,
			},
			{
				name: "a link to a file of another execution",
				change: {
					alter: (directory: string) => {
						const other = join(
							directory,
							"task",
							completedTaskId,
							"execution",
							executionId,
							"file",
						);
						mkdirSync(other, { recursive: true });
						writeFileSync(join(other, "output.md"), "x");
						applyChange(
							directory,
							editEvidence(2, {
								from: outputLink,
								to: `file:///task/${completedTaskId}/execution/${executionId}/file/output.md`,
							}),
						);
					},
				},
				reason:
					/evidence\/evidence_\w+\/record\.md: error\.evidence\.link\.outside_execution_directory/,
			},
			{
				name: "a link to a symbolic link",
				change: {
					alter: (directory: string) => {
						const file = outputFileOf(directory);
						rmSync(file);
						symlinkSync("/etc/hosts", file);
					},
				},
				reason: symbolicLinkReason,
			},
			...[
				{
					partList: [completedExecutionPath, "file"],
					reason: symbolicLinkReason,
				},
				{
					partList: [completedExecutionPath],
					reason:
						/task\/task_\w+\/execution\/execution_\w+: error\.directory\.record\.symbolic_link/,
				},
				{
					partList: ["task", completedTaskId, "execution"],
					reason:
						/task\/task_\w+\/execution: error\.directory\.execution\.symbolic_link/,
				},
			].map((linked) => ({
				name: `a link through ${linked.partList.join("/")} that is a symbolic link`,
				change: {
					alter: (directory: string) => {
						const path = join(directory, ...linked.partList);
						renameSync(path, join(directory, "elsewhere"));
						symlinkSync(join(directory, "elsewhere"), path);
					},
				},
				reason: linked.reason,
			})),
		]);
	});
});

const retriedTaskId = "task_01M981GB8RE1MZAT152CFPM7ZZ";
const thirdExecutionId = "execution_01M981GB8XVZ5VE0P64ZNP9VR4";
const lastEndLine = "ended_at: 1765098600000\n";

const afterCompletedReason =
	/task\/task_\w+\/execution\/execution_01M981GB8WVZ5VE0P64ZNP9VR4\/record\.md: error\.directory\.execution\.after_completed/;

interface ExecutionDraft {
	id: string;
	lineList: string[];
}

const executionRecordOf = (id: string, lineList: string[]): string =>
	[
		"---",
		"version: 1",
		`id: ${id}`,
		...lineList,
		`worker_id: ${workerId}`,
		"platform: container",
		"evidence: []",
		"---",
		"",
		"## Error",
		"",
	].join("\n");

const taskIdPrefix = "task_id: ";

const writeExecution = (directory: string, draft: ExecutionDraft): void => {
	const taskId =
		draft.lineList
			.find((line) => line.startsWith(taskIdPrefix))
			?.slice(taskIdPrefix.length) ?? "";
	const path = join(directory, "task", taskId, "execution", draft.id);
	mkdirSync(path, { recursive: true });
	writeFileSync(
		join(path, recordFile),
		executionRecordOf(draft.id, draft.lineList),
	);
};

const completeFirstExecution: Change = {
	alter: (directory: string) => {
		edit({
			directory,
			path: evidencePathOf(directory, 1),
			from: "exit_code: 1",
			to: "exit_code: 0",
		});
	},
};

const endFirstExecutionLater: Change = {
	alter: (directory: string) => {
		edit({
			directory,
			path: pathListOf(directory, "execution")[0] ?? "",
			from: endLine,
			to: "",
		});
	},
};

const runLastExecution: Change = {
	alter: (directory: string) => {
		edit({
			directory,
			path: pathListOf(directory, "execution")[1] ?? "",
			from: lastEndLine,
			to: "",
		});
		applyChange(directory, setStatus("executing"));
	},
};

describe("validate several executions", { concurrency: true }, () => {
	test("happy case: accepts two executions of one task and shows the outcome of each", async () => {
		const result = await validateAfter("retried", keep);
		accept(result);
		assert.match(
			result.output,
			/task_\w+: completed\nexecution_\w+: blocked\nexecution_\w+: completed\n$/,
		);
	});

	test("edge case: shows the last execution as running while it has no end", async () => {
		await acceptEach("retried", [
			{
				name: "the last execution runs",
				change: runLastExecution,
				shown:
					/task_\w+: executing\nexecution_\w+: blocked\nexecution_\w+: running\n$/,
			},
		]);
	});

	test("edge case: refuses executions that run or overlap out of order, and an evidence that belongs to two of them", async () => {
		await refuseEach("retried", [
			{
				name: "two executions that run",
				change: listOf(endFirstExecutionLater, runLastExecution),
				reason:
					/task\/task_\w+: error\.directory\.execution\.multiple_running \{"count":2\}/,
			},
			{
				name: "a first execution that still runs after the last one ended",
				change: endFirstExecutionLater,
				reason:
					/execution\/execution_01M981GB8V1CQZ5GG4FAQQJ6X4\/record\.md: error\.directory\.execution\.running_not_last/,
			},
			{
				name: "a second execution that starts before the first one ends",
				change: {
					alter: (directory: string) => {
						edit({
							directory,
							path: pathListOf(directory, "execution")[1] ?? "",
							from: "started_at: 1765098000000",
							to: "started_at: 1765094500000",
						});
					},
				},
				reason:
					/execution\/execution_01M981GB8WVZ5VE0P64ZNP9VR4\/record\.md: error\.execution\.started_at\.before_previous_end/,
			},
			{
				name: "an evidence that links a file of the other execution",
				change: {
					alter: (directory: string) => {
						const pathList = pathListOf(directory, "execution");
						edit({
							directory,
							path: pathListOf(directory, "evidence").at(-1) ?? "",
							from: `execution/${idOf(pathList[1] ?? "")}/file/`,
							to: `execution/${idOf(pathList[0] ?? "")}/file/`,
						});
					},
				},
				reason:
					/evidence\/evidence_\w+\/record\.md: error\.evidence\.link\.outside_execution_directory/,
			},
			{
				name: "an evidence that two executions list",
				change: {
					alter: (directory: string) => {
						const pathList = pathListOf(directory, "execution");
						const id = idOf(pathOf(directory, "evidence"));
						edit({
							directory,
							path: pathList[1] ?? "",
							from: "evidence:\n",
							to: `evidence:\n  - ${id}\n`,
						});
					},
				},
				reason:
					/execution\/execution_\w+\/record\.md: error\.execution\.evidence\.missing_record/,
			},
		]);
	});

	test("edge case: refuses an execution after a completed one", async () => {
		await refuseEach("retried", [
			{
				name: "a blocked execution after a completed one",
				change: {
					alter: (directory: string) => {
						applyChange(directory, completeFirstExecution);
						edit({
							directory,
							path: evidencePathOf(directory, 4),
							from: "exit_code: 0",
							to: "exit_code: 1",
						});
						applyChange(directory, setStatus("blocked"));
					},
				},
				reason: new RegExp(`^${afterCompletedReason.source}\n$`),
			},
			{
				name: "a running execution after a completed one",
				change: listOf(completeFirstExecution, runLastExecution),
				reason: new RegExp(`^${afterCompletedReason.source}\n$`),
			},
			{
				name: "a completed execution after a completed one",
				change: completeFirstExecution,
				reason: new RegExp(`^${afterCompletedReason.source}\n$`),
			},
			{
				name: "a blocked execution after a completed one, of a task that is still completed",
				change: {
					alter: (directory: string) => {
						applyChange(directory, completeFirstExecution);
						edit({
							directory,
							path: pathListOf(directory, "execution")[1] ?? "",
							from: "## Error\n",
							to: "## Error\n\nerror.agent.run.failed\n",
						});
					},
				},
				reason: new RegExp(`^${afterCompletedReason.source}\n$`),
			},
			{
				name: "each of two executions after a completed one",
				change: {
					alter: (directory: string) => {
						applyChange(directory, completeFirstExecution);
						writeExecution(directory, {
							id: thirdExecutionId,
							lineList: [
								`task_id: ${retriedTaskId}`,
								"started_at: 1765098700000",
								"ended_at: 1765098800000",
							],
						});
						applyChange(directory, setStatus("blocked"));
					},
				},
				reason: new RegExp(
					`^${afterCompletedReason.source}\ntask/${retriedTaskId}/execution/${thirdExecutionId}/record\\.md: error\\.directory\\.execution\\.after_completed\n$`,
				),
			},
		]);
	});
});

const severalTaskIdList = [
	"task_01M9AJMHTH987VSDP6R7FRKVP6",
	"task_01M9AJMHTSTP4MSNE988NTZ5J4",
	"task_01M9AJMHTT8M8WVHP59RGFHTC3",
];
const severalExecutionIdList = [
	"execution_01M9AJMHTVJC1KTC3W3CMA2JED",
	"execution_01M9AJMHTXM09FX6HGNTWQ77XQ",
];
const laterExecutionId = "execution_01M9AJMHTZM09FX6HGNTWQ77XQ";

const editSeveral = (table: string, position: number): RecordEdit => ({
	table,
	position,
	file: recordFile,
	from: "",
	to: "",
});

describe("validate several tasks", { concurrency: true }, () => {
	test("happy case: accepts a root with several tasks, and shows each task with its status and its executions", async () => {
		const result = await validateAfter("several", keep);
		accept(result);
		assert.equal(
			result.output,
			[
				"The root follows the contract.",
				`${severalTaskIdList[0]}: completed`,
				`${severalExecutionIdList[0]}: completed`,
				`${severalTaskIdList[1]}: executing`,
				`${severalExecutionIdList[1]}: running`,
				`${severalTaskIdList[2]}: pending`,
				"",
			].join("\n"),
		);
	});

	test("edge case: applies the rules of the executions to each task, and not to the root", async () => {
		await acceptEach("several", [
			{
				name: "one running execution for each of two tasks",
				change: {
					alter: (directory: string) => {
						applyChange(directory, {
							...editSeveral("execution", 0),
							from: endLine,
						});
						applyChange(directory, {
							...editSeveral("task", 0),
							file: runtimeFile,
							from: '"status": 3',
							to: `"status": 2, "worker_id": "${workerId}", "visible_at": ${visibleAt}`,
						});
					},
				},
				shown: /: executing\nexecution_\w+: running\ntask_\w+: executing\n/,
			},
			{
				name: "an execution of one task that starts before the execution of another task ended",
				change: {
					...editSeveral("execution", 1),
					from: "started_at: 1765098000000",
					to: "started_at: 1765094500000",
				},
			},
			{
				name: "an execution of one task after a completed execution of another task",
				change: {
					alter: (directory: string) => {
						writeExecution(directory, {
							id: laterExecutionId,
							lineList: [
								`task_id: ${severalTaskIdList[2]}`,
								"started_at: 1765099000000",
							],
						});
						applyChange(directory, {
							...editSeveral("task", 2),
							file: runtimeFile,
							from: '"status": 0',
							to: `"status": 2, "worker_id": "${workerId}", "visible_at": ${visibleAt}`,
						});
					},
				},
				shown: new RegExp(
					`${severalTaskIdList[2]}: executing\n${laterExecutionId}: running\n$`,
				),
			},
		]);
	});

	test("edge case: refuses a task that breaks a rule beside tasks that keep it, and names its files", async () => {
		await refuseEach("several", [
			{
				name: "two running executions of one task",
				change: {
					alter: (directory: string) => {
						writeExecution(directory, {
							id: laterExecutionId,
							lineList: [
								`task_id: ${severalTaskIdList[1]}`,
								"started_at: 1765099000000",
							],
						});
					},
				},
				reason: new RegExp(
					`^task/${severalTaskIdList[1]}: error\\.directory\\.execution\\.multiple_running \\{"count":2\\}\ntask/${severalTaskIdList[1]}/execution/${severalExecutionIdList[1]}/record\\.md: error\\.directory\\.execution\\.running_not_last\n$`,
				),
			},
			{
				name: "an execution after the completed execution of its task",
				change: {
					alter: (directory: string) => {
						writeExecution(directory, {
							id: laterExecutionId,
							lineList: [
								`task_id: ${severalTaskIdList[0]}`,
								"started_at: 1765099000000",
								"ended_at: 1765099100000",
							],
						});
						applyChange(directory, setStatus("blocked"));
					},
				},
				reason: new RegExp(
					`^task/${severalTaskIdList[0]}/execution/${laterExecutionId}/record\\.md: error\\.directory\\.execution\\.after_completed\n$`,
				),
			},
			{
				name: "a status that the executions of its task cannot give",
				change: {
					...editSeveral("task", 2),
					file: runtimeFile,
					from: '"status": 0',
					to: '"status": 3',
				},
				reason: new RegExp(
					`^task/${severalTaskIdList[2]}/runtime\\.json: error\\.task\\.status\\.unreachable \\{"status":3,"last_execution":"none"\\}\n$`,
				),
			},
			{
				name: "a verification of a command that only another task holds",
				change: {
					...editSeveral("task", 0),
					from: "  - pnpm run check",
					to: "  - pnpm run lint",
				},
				reason:
					/^task\/task_\w+\/execution\/execution_\w+\/evidence\/evidence_\w+\/record\.md: error\.evidence\.verification\.unknown_command \{"command":"pnpm run check"\}\n$/,
			},
			{
				name: "a task with no runtime file beside two tasks with one",
				change: {
					alter: (directory: string) => {
						rmSync(
							join(directory, "task", severalTaskIdList[2] ?? "", runtimeFile),
						);
					},
				},
				reason: new RegExp(
					`^task/${severalTaskIdList[2]}/runtime\\.json: error\\.directory\\.runtime\\.missing\n$`,
				),
			},
		]);
	});
});

interface Pair {
	lastExecution: string;
	example: string;
	change: Change;
	statusList: StatusName[];
}

const pairList: Pair[] = [
	{
		lastExecution: "none",
		example: "available",
		change: keep,
		statusList: ["pending", "available", "paused", "discarded", "executing"],
	},
	{
		lastExecution: "running",
		example: "completed",
		change: editExecution(endLine, ""),
		statusList: ["executing", "paused"],
	},
	{
		lastExecution: "completed",
		example: "completed",
		change: keep,
		statusList: ["executing", "completed", "paused"],
	},
	{
		lastExecution: "blocked",
		example: "blocked",
		change: keep,
		statusList: ["executing", "blocked", "available", "paused", "discarded"],
	},
];

const statusNameList = Object.keys(statusByName) as StatusName[];

const refusedListOf = (pair: Pair): StatusName[] =>
	statusNameList.filter((name) => !pair.statusList.includes(name));

describe("status of a task", { concurrency: true }, () => {
	test("happy case: accepts each status that the executions of the task can give", async () => {
		await Promise.all(
			pairList.map((pair) =>
				acceptEach(
					pair.example,
					pair.statusList.map((name) => ({
						name: `${name} when the last execution is ${pair.lastExecution}`,
						change: listOf(pair.change, setStatus(name)),
						shown: new RegExp(`task_\\w+: ${name}\n`),
					})),
				),
			),
		);
		assert.equal(pairList.flatMap((pair) => pair.statusList).length, 15);
	});

	test("edge case: refuses each status that the executions of the task cannot give", async () => {
		await Promise.all(
			pairList.map((pair) =>
				refuseEach(
					pair.example,
					refusedListOf(pair).map((name) => ({
						name: `${name} when the last execution is ${pair.lastExecution}`,
						change: listOf(pair.change, setStatus(name)),
						reason: new RegExp(
							`^task/task_\\w+/runtime\\.json: error\\.task\\.status\\.unreachable \\{"status":${statusByName[name]},"last_execution":"${pair.lastExecution}"\\}\n$`,
						),
					})),
				),
			),
		);
		assert.equal(pairList.flatMap(refusedListOf).length, 13);
	});

	test("edge case: accepts an empty section only while the status is pending or discarded", async () => {
		const emptyRequirement = editTask(
			'The server answers `GET /health` with status 200 and the body `{"status":"ok"}`.\n',
			"",
		);
		const emptyCriterion = editTask(
			"The endpoint needs no token. The existing endpoints keep their behaviour.\n",
			"  \n",
		);
		await acceptEach("available", [
			{
				name: "a pending task with an empty requirement",
				change: [emptyRequirement, setStatus("pending")],
				shown: /task_\w+: pending\n$/,
			},
			{
				name: "a pending task with a criterion of two spaces, and an empty requirement",
				change: [emptyRequirement, emptyCriterion, setStatus("pending")],
				shown: /task_\w+: pending\n$/,
			},
			{
				name: "a discarded task with an empty requirement",
				change: [emptyRequirement, setStatus("discarded")],
				shown: /task_\w+: discarded\n$/,
			},
			{
				name: "a discarded task with a criterion of two spaces, and an empty requirement",
				change: [emptyRequirement, emptyCriterion, setStatus("discarded")],
				shown: /task_\w+: discarded\n$/,
			},
		]);
		await refuseEach(
			"available",
			statusNameList
				.filter((name) => name !== "pending" && name !== "discarded")
				.flatMap((name) => [
					{
						name: `the status ${name} with an empty requirement`,
						change: [emptyRequirement, setStatus(name)],
						reason:
							/^task\/task_\w+\/record\.md: error\.task\.requirement\.empty \{"path":"requirement"\}\n$/,
					},
					{
						name: `the status ${name} with a criterion of two spaces`,
						change: [emptyCriterion, setStatus(name)],
						reason:
							/^task\/task_\w+\/record\.md: error\.task\.criterion\.empty \{"path":"criterion"\}\n$/,
					},
				]),
		);
	});
});

interface RoundDraft {
	position: number;
	round: number;
	exitCode: number;
}

const evidenceListPattern = "evidence:\n";

const addRound = (directory: string, draft: RoundDraft): void => {
	const path = evidencePathOf(directory, draft.position);
	const id = idOf(path);
	const roundId = `${id.slice(0, -3)}R${draft.round}${draft.position}`;
	const target = join(dirname(dirname(path)), roundId);
	mkdirSync(join(directory, target));
	const record = readFileSync(join(directory, path), "utf8")
		.split("\n")
		.filter((line) => !line.startsWith("link: "))
		.map((line) => {
			if (line.startsWith("  exit_code: ")) {
				return `  exit_code: ${draft.exitCode}`;
			}
			return line.startsWith("  round: ") ? `  round: ${draft.round}` : line;
		})
		.join("\n")
		.replace(id, roundId);
	writeFileSync(join(directory, target, recordFile), record);
	const executionPath = pathOf(directory, "execution");
	const text = readFileSync(join(directory, executionPath), "utf8");
	const start = text.indexOf(evidenceListPattern) + evidenceListPattern.length;
	const end = text.indexOf("---", start);
	const idList = [
		...text
			.slice(start, end)
			.split("\n")
			.filter((line) => line !== ""),
		`  - ${roundId}`,
	].sort();
	writeFileSync(
		join(directory, executionPath),
		`${text.slice(0, start)}${idList.join("\n")}\n${text.slice(end)}`,
	);
};

describe("outcome", { concurrency: true }, () => {
	test("happy case: is completed when each command has a verification with exit code 0", async () => {
		const result = await validateAfter("completed", keep);
		accept(result);
		assert.match(result.output, /execution_\w+: completed\n$/);
	});

	test("edge case: is blocked when a command failed, a command has no evidence, or the error section holds text", async () => {
		await Promise.all([
			acceptEach("blocked", [
				{
					name: "one command exited with another code",
					change: keep,
					shown: /execution_\w+: blocked\n$/,
				},
			]),
			acceptEach("completed", [
				{
					name: "one command has no evidence",
					change: {
						alter: (directory: string) => {
							const path = evidencePathOf(directory, 1);
							applyChange(directory, editExecution(`  - ${idOf(path)}\n`, ""));
							rmSync(join(directory, dirname(path)), { recursive: true });
							rmSync(join(fileDirectoryOf(directory), "verification", "2.txt"));
							applyChange(directory, setStatus("blocked"));
						},
					},
					shown: /execution_\w+: blocked\n$/,
				},
				{
					name: "the error section is not empty",
					change: listOf(
						editExecution(
							"## Error",
							"## Error\n\nError: the model request failed",
						),
						setStatus("blocked"),
					),
					shown: /execution_\w+: blocked\n$/,
				},
			]),
		]);
	});

	test("edge case: reads only the verification of the last round", async () => {
		await acceptEach("completed", [
			{
				name: "round 0 failed at the second command, and round 1 passed both",
				change: {
					alter: (directory: string) => {
						applyChange(
							directory,
							editEvidence(1, { from: "exit_code: 0", to: "exit_code: 1" }),
						);
						addRound(directory, { position: 0, round: 1, exitCode: 0 });
						addRound(directory, { position: 1, round: 1, exitCode: 0 });
					},
				},
				shown: /task_\w+: completed\nexecution_\w+: completed\n$/,
			},
			{
				name: "round 0 passed, and round 1 failed at the first command",
				change: {
					alter: (directory: string) => {
						addRound(directory, { position: 0, round: 1, exitCode: 1 });
						addRound(directory, { position: 1, round: 1, exitCode: 0 });
						applyChange(directory, setStatus("blocked"));
					},
				},
				shown: /execution_\w+: blocked\n$/,
			},
			{
				name: "round 2 ran only the first command, cut by a message",
				change: {
					alter: (directory: string) => {
						addRound(directory, { position: 0, round: 1, exitCode: 0 });
						addRound(directory, { position: 1, round: 1, exitCode: 0 });
						addRound(directory, { position: 0, round: 2, exitCode: 0 });
						applyChange(directory, setStatus("blocked"));
					},
				},
				shown: /execution_\w+: blocked\n$/,
			},
		]);
	});

	test("edge case: is absent while the execution runs", async () => {
		await acceptEach("completed", [
			{
				name: "the execution runs",
				change: running,
				shown: /execution_\w+: running\n$/,
				hidden: /execution_\w+: (completed|blocked)/,
			},
		]);
	});

	test("edge case: is completed with an empty verification list and an empty error", async () => {
		await acceptEach("available", [
			{
				name: "an empty verification list and an empty error",
				change: {
					alter: (directory: string) => {
						const id = idOf(pathOf(directory, "task"));
						applyChange(directory, editTask(verification, "verification: []"));
						writeExecution(directory, {
							id: executionId,
							lineList: [
								`task_id: ${id}`,
								"started_at: 1765094400000",
								"ended_at: 1765095240000",
							],
						});
						applyChange(directory, setStatus("completed"));
					},
				},
				shown: /task_\w+: completed\nexecution_\w+: completed\n$/,
			},
		]);
	});
});

const heldExecutionPath = `task/${severalTaskIdList[1]}/execution/${severalExecutionIdList[1]}/${recordFile}`;
const heldLease = `"worker_id": "${workerId}",\n\t"visible_at": 1765101599000`;
const heartbeatLine = "heartbeat_at: 1765098010000";

const editHeldRuntime = (from: string, to: string): RecordEdit => ({
	...editSeveral("task", 1),
	file: runtimeFile,
	from,
	to,
});

const editHeldExecution = (from: string, to: string): RecordEdit => ({
	...editSeveral("execution", 1),
	from,
	to,
});

const runtimeOf = (status: number, column: string): RuntimeWrite =>
	writeRuntime(`{"version": 1, "status": ${status}, "message": []${column}}`);

const heartbeatErrorOf = (code: string): RegExp =>
	new RegExp(
		`^task/task_\\w+/execution/execution_\\w+/record\\.md: error\\.execution\\.heartbeat_at\\.${code} \\{"path":"heartbeat_at"\\}\n`,
	);

const runtimeErrorOf = (code: string, path: string): RegExp =>
	new RegExp(
		`^task/task_\\w+/runtime\\.json: error\\.task\\.${code} \\{"path":"${path}"\\}\n$`,
	);

describe("validate the lease of a task and the heartbeat of an execution", {
	concurrency: true,
}, () => {
	test("happy case: accepts a task that a worker holds until its deadline, and an execution with its last heartbeat", async () => {
		const result = await validateAfter("several", keep);
		accept(result);
		assert.match(
			result.output,
			new RegExp(
				`${severalTaskIdList[1]}: executing\n${severalExecutionIdList[1]}: running\n`,
			),
		);
	});

	test("edge case: accepts a deadline that passed, a paused task that keeps its lease or has none, and a heartbeat at the start or at the end", async () => {
		await acceptEach("several", [
			{
				name: "a deadline that passed long ago",
				change: editHeldRuntime(
					'"visible_at": 1765101599000',
					'"visible_at": 0',
				),
				shown: /: executing\n/,
			},
			{
				name: "a deadline at the last moment",
				change: editHeldRuntime(
					'"visible_at": 1765101599000',
					'"visible_at": 8640000000000000',
				),
				shown: /: executing\n/,
			},
			{
				name: "a paused task with a running execution keeps its lease",
				change: editHeldRuntime('"status": 2', '"status": -2'),
				shown: new RegExp(`${severalTaskIdList[1]}: paused\n`),
			},
			{
				name: "a running execution with no heartbeat yet",
				change: editHeldExecution(`${heartbeatLine}\n`, ""),
				shown: /execution_\w+: running\n/,
			},
			{
				name: "a heartbeat at the start of the execution",
				change: editHeldExecution(heartbeatLine, "heartbeat_at: 1765098000000"),
				shown: /execution_\w+: running\n/,
			},
			{
				name: "a paused task whose execution ended and that holds no lease",
				change: [
					editHeldRuntime(`"status": 2,\n\t${heldLease}`, '"status": -2'),
					editHeldExecution(
						heartbeatLine,
						`${heartbeatLine}\nended_at: 1765098020000`,
					),
				],
				shown: new RegExp(`${severalTaskIdList[1]}: paused\n`),
			},
		]);
		await acceptEach("completed", [
			{
				name: "a heartbeat at the end of the execution",
				change: editExecution(
					"heartbeat_at: 1765095230000",
					"heartbeat_at: 1765095240000",
				),
				shown: /execution_\w+: completed\n/,
			},
			{
				name: "an ended execution with no heartbeat",
				change: editExecution("heartbeat_at: 1765095230000\n", ""),
				shown: /execution_\w+: completed\n/,
			},
		]);
	});

	test("edge case: refuses a lease column that breaks its schema, comes alone, is missing while executing or is held in another status", async () => {
		const lease = `"worker_id": "${workerId}", "visible_at": ${visibleAt}`;
		await refuseEach("available", [
			{
				name: "a worker id with no deadline",
				change: runtimeOf(2, `, "worker_id": "${workerId}"`),
				reason: runtimeErrorOf("worker_id.without_visible_at", "worker_id"),
			},
			{
				name: "a deadline with no worker id",
				change: runtimeOf(-2, `, "visible_at": ${visibleAt}`),
				reason: runtimeErrorOf("visible_at.without_worker_id", "visible_at"),
			},
			{
				name: "an executing task with no lease",
				change: runtimeOf(2, ""),
				reason: runtimeErrorOf("worker_id.missing", "worker_id"),
			},
			...[
				["pending", 0],
				["available", 1],
				["blocked", -1],
				["completed", 3],
				["discarded", -3],
			].map(([name, status]) => ({
				name: `a ${name} task with a lease`,
				change: runtimeOf(Number(status), `, ${lease}`),
				reason: runtimeErrorOf("worker_id.unexpected", "worker_id"),
			})),
			...["agent_01M97XEYR9ZQ8N5M2J7H9XCVAB", "worker_1", ""].map((value) => ({
				name: `a worker id ${JSON.stringify(value)}`,
				change: runtimeOf(
					2,
					`, "worker_id": "${value}", "visible_at": ${visibleAt}`,
				),
				reason: runtimeErrorOf("worker_id.malformed_pattern", "worker_id"),
			})),
			...[
				["-1", "too_small"],
				["8640000000000001", "too_big"],
				["1.5", "invalid_type"],
				['"1765101600000"', "invalid_type"],
			].map(([value, reason]) => ({
				name: `a deadline ${value}`,
				change: runtimeOf(
					2,
					`, "worker_id": "${workerId}", "visible_at": ${value}`,
				),
				reason: runtimeErrorOf(`visible_at.${reason}`, "visible_at"),
			})),
		]);
	});

	test("edge case: refuses a running execution that the worker of the lease did not open", async () => {
		const notHolder = new RegExp(
			`^${heldExecutionPath.replaceAll(".", "\\.")}: error\\.execution\\.worker_id\\.not_holder\n$`,
		);
		await refuseEach("several", [
			{
				name: "an executing task held by another worker",
				change: editHeldRuntime(workerId, otherId(workerId)),
				reason: notHolder,
			},
			{
				name: "a paused task held by another worker",
				change: [
					editHeldRuntime(workerId, otherId(workerId)),
					editHeldRuntime('"status": 2', '"status": -2'),
				],
				reason: notHolder,
			},
			{
				name: "a paused task with no lease",
				change: editHeldRuntime(`"status": 2,\n\t${heldLease}`, '"status": -2'),
				reason: notHolder,
			},
		]);
	});

	test("edge case: refuses a heartbeat before the start or after the end of its execution, or that breaks its schema", async () => {
		await refuseEach("completed", [
			{
				name: "a heartbeat before the start",
				change: editExecution(
					"heartbeat_at: 1765095230000",
					"heartbeat_at: 1765094399999",
				),
				reason: heartbeatErrorOf("before_started_at"),
			},
			{
				name: "a heartbeat after the end",
				change: editExecution(
					"heartbeat_at: 1765095230000",
					"heartbeat_at: 1765095240001",
				),
				reason: heartbeatErrorOf("after_ended_at"),
			},
			...[
				["-1", "too_small"],
				["1.5", "invalid_type"],
				["'1765095230000'", "invalid_type"],
			].map(([value, reason]) => ({
				name: `a heartbeat ${value}`,
				change: editExecution(
					"heartbeat_at: 1765095230000",
					`heartbeat_at: ${value}`,
				),
				reason: heartbeatErrorOf(reason ?? ""),
			})),
		]);
	});
});

const messageTaskId = "task_01M9AJMHTSTP4MSNE988NTZ5J4";
const messageExecutionId = "execution_01M9AJMHTXM09FX6HGNTWQ77XQ";
const messageId = "message_01M9AJMHTZ3Q8V6K2N4P7R9T1W";
const messageStartedAt = 1765098000000;
const messageTextLimit = 65_536;
const messageWaitLimit = 100;

interface MessageDraft {
	id?: string;
	execution_id?: string;
	text?: unknown;
	created_at?: unknown;
	[key: string]: unknown;
}

const messageOf = (draft: MessageDraft = {}): MessageDraft => ({
	id: messageId,
	execution_id: messageExecutionId,
	text: "use the v2 endpoint",
	created_at: messageStartedAt + 5000,
	...draft,
});

const messageRuntimeOf = (status: number, messageList: unknown): string =>
	JSON.stringify({
		version: 1,
		status,
		worker_id: workerId,
		visible_at: 1765101599000,
		message: messageList,
	});

const withMessage = (messageList: unknown, status = 2): RuntimeWrite =>
	writeRuntime(messageRuntimeOf(status, messageList));

const messageIdOf = (position: number): string =>
	`${messageId.slice(0, -3)}${String(position).padStart(3, "0")}`;

const messageFormErrorOf = (code: string, path: string): RegExp =>
	new RegExp(
		`^task/${messageTaskId}/runtime\\.json: error\\.task\\.message\\.${code} \\{"path":"${path}"\\}\n$`,
	);

const messageLinkErrorOf = (code: string, id = messageId): RegExp =>
	new RegExp(
		`task/${messageTaskId}/runtime\\.json: error\\.task\\.message\\.${code} \\{"message":"${id}"\\}\n`,
	);

describe("validate the messages of a task", { concurrency: true }, () => {
	test("happy case: accepts a message that waits for the running execution of an executing task", async () => {
		const result = await validateAfter("message", keep);
		accept(result);
		assert.match(
			result.output,
			new RegExp(
				`${messageTaskId}: executing\n${messageExecutionId}: running\n$`,
			),
		);
	});

	test("edge case: accepts a message at each limit, several messages, and a paused task that keeps its messages", async () => {
		await acceptEach("message", [
			{
				name: "a text of the limit in bytes, with several lines",
				change: withMessage([
					messageOf({ text: `a\n${"é".repeat((messageTextLimit - 2) / 2)}` }),
				]),
			},
			{
				name: "the limit of waiting messages",
				change: withMessage(
					Array.from({ length: messageWaitLimit }, (_item, position) =>
						messageOf({ id: messageIdOf(position) }),
					),
				),
			},
			{
				name: "a message created at the start of its execution",
				change: withMessage([messageOf({ created_at: messageStartedAt })]),
			},
			{
				name: "a paused task that keeps its message",
				change: withMessage([messageOf()], -2),
				shown: new RegExp(`${messageTaskId}: paused\n`),
			},
			{
				name: "no message",
				change: withMessage([]),
			},
		]);
	});

	test("edge case: refuses a message that breaks its form", async () => {
		await refuseEach("message", [
			{
				name: "a message that is not a map",
				change: withMessage(["use the v2 endpoint"]),
				reason: messageFormErrorOf("invalid_type", "message.0"),
			},
			{
				name: "a message with a key it does not know",
				change: withMessage([messageOf({ kind: "note" })]),
				reason:
					/^task\/task_\w+\/runtime\.json: error\.task\.message\.unknown_key \{"path":"message\.0","key":"kind"\}\n$/,
			},
			{
				name: "a message with no text",
				change: withMessage([messageOf({ text: undefined })]),
				reason: messageFormErrorOf("missing", "message.0.text"),
			},
			{
				name: "a text that is empty after the trim",
				change: withMessage([messageOf({ text: " \n " })]),
				reason: messageFormErrorOf("too_small", "message.0.text"),
			},
			{
				name: "a text one byte over the limit",
				change: withMessage([
					messageOf({ text: `abc${"é".repeat((messageTextLimit - 2) / 2)}` }),
				]),
				reason: messageFormErrorOf("too_big", "message.0.text"),
			},
			{
				name: "one message over the limit of waiting messages",
				change: withMessage(
					Array.from({ length: messageWaitLimit + 1 }, (_item, position) =>
						messageOf({ id: messageIdOf(position) }),
					),
				),
				reason: messageFormErrorOf("too_big", "message"),
			},
			{
				name: "an id of another entity",
				change: withMessage([messageOf({ id: messageExecutionId })]),
				reason: messageFormErrorOf("malformed_pattern", "message.0.id"),
			},
			{
				name: "a creation time that is not an integer",
				change: withMessage([messageOf({ created_at: 1.5 })]),
				reason: messageFormErrorOf("invalid_type", "message.0.created_at"),
			},
		]);
	});

	test("edge case: refuses a message that does not belong to a running execution of its task, comes twice or comes before its execution", async () => {
		await refuseEach("message", [
			{
				name: "a message of an execution that the task does not hold",
				change: withMessage([
					messageOf({ execution_id: otherId(messageExecutionId) }),
				]),
				reason: messageLinkErrorOf("execution_unknown"),
			},
			{
				name: "a message of an execution that ended",
				change: [
					editExecution(
						"heartbeat_at: 1765098010000",
						"heartbeat_at: 1765098010000\nended_at: 1765098020000",
					),
					setStatus("paused"),
					withMessage([messageOf()], -2),
				],
				reason: messageLinkErrorOf("execution_ended"),
			},
			{
				name: "a message in a task that is not executing or paused",
				change: writeRuntime(
					JSON.stringify({ version: 1, status: 3, message: [messageOf()] }),
				),
				reason: messageLinkErrorOf("unexpected"),
			},
			{
				name: "two messages with one id",
				change: withMessage([messageOf(), messageOf({ text: "again" })]),
				reason: messageLinkErrorOf("duplicated_id"),
			},
			{
				name: "a message created before its execution started",
				change: withMessage([messageOf({ created_at: messageStartedAt - 1 })]),
				reason: messageLinkErrorOf("before_started_at"),
			},
		]);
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
