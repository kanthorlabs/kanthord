import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import {
	cpSync,
	type DisposableTempDir,
	existsSync,
	mkdirSync,
	mkdtempDisposableSync,
	readdirSync,
	readFileSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { ProcessLimit } from "./limit.ts";

export interface Run {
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

export interface RecordEdit extends Replacement {
	table: string;
	position: number;
	file: string;
}

export interface RuntimeWrite {
	runtime: string;
}

interface StatusWrite {
	status: StatusName;
}

interface ChangeStep {
	alter(directory: string): void;
}

export type Change =
	| RecordEdit
	| RuntimeWrite
	| StatusWrite
	| ChangeStep
	| Change[];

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

export const repository = resolve(import.meta.dirname, "..", "..");
export const command = join(repository, "contracts", "src", "command.ts");
export const exampleDirectory = join(repository, "contracts", "example");
export const recordFile = "record.md";
export const runtimeFile = "runtime.json";
export const executionId = "execution_01M97XEYRE88BQE94WCW644Y64";
export const completedExecutionId = "execution_01M97XEYRDEXXFFW2QQCVZ46F4";
export const completedTaskId = "task_01M97XEYRDEXXFFW2QQCVZ46F3";
export const completedExecutionPath = `task/${completedTaskId}/execution/${completedExecutionId}`;
export const fileLinkPrefix = `file:///${completedExecutionPath}/file/`;
export const endLine = "ended_at: 1765095240000\n";
export const address = "git@github.com:kanthorlabs/example.git#main";
export const workerId = "worker_01M97XEYR9ZQ8N5M2J7H9XCVAB";
export const exampleModel = "anthropic/claude-sonnet-5-5:high";
export const exampleRevision = "658f4730ab1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e";
export const verification =
	"verification:\n  - pnpm run check\n  - pnpm run test:health";
const acceptedOutput = "The root follows the contract";
export const statusByName = {
	discarded: -3,
	paused: -2,
	blocked: -1,
	pending: 0,
	available: 1,
	executing: 2,
	completed: 3,
};

export type StatusName = keyof typeof statusByName;

export const contract = (argumentList: string[]): Promise<Run> =>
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

export const temporaryDirectory = (): DisposableTempDir =>
	mkdtempDisposableSync(join(tmpdir(), "kanthord-contract-"));

const validateLimit = new ProcessLimit();

export const validateAfter = async (
	example: string,
	change: Change,
): Promise<Run> => {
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

export const pathListOf = (directory: string, table: string): string[] =>
	recordDirectoryListOf(directory, table).map(
		(recordDirectory) => `${recordDirectory}/${recordFile}`,
	);

export const pathOf = (directory: string, table: string): string => {
	const path = pathListOf(directory, table)[0];
	assert.ok(path, `no record of the table ${table}`);
	return path;
};

export const evidencePathOf = (directory: string, position: number): string => {
	const path = pathListOf(directory, "evidence")[position];
	assert.ok(path, `no evidence at position ${position}`);
	return path;
};

export const runtimePathOf = (directory: string): string =>
	join(dirname(pathOf(directory, "task")), runtimeFile);

export const edit = (params: EditParams): void => {
	const file = join(params.directory, params.path);
	const text = readFileSync(file, "utf8");
	assert.ok(text.includes(params.from), `${params.path} holds ${params.from}`);
	writeFileSync(file, text.replace(params.from, params.to));
};

export const editTask = (from: string, to: string): RecordEdit => ({
	table: "task",
	position: 0,
	file: recordFile,
	from,
	to,
});

export const editExecution = (from: string, to: string): RecordEdit => ({
	...editTask(from, to),
	table: "execution",
});

export const editEvidence = (
	position: number,
	change: Replacement,
): RecordEdit => ({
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

export const applyChange = (directory: string, change: Change): void => {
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

export const listOf = (...changeList: Change[]): Change => changeList;

export const writeRuntime = (runtime: string): RuntimeWrite => ({ runtime });

const leaseStatusNameList: StatusName[] = ["executing", "paused"];
export const visibleAt = 1765101600000;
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

export const setStatus = (name: StatusName): StatusWrite => ({ status: name });

const writeStatus = (directory: string, name: StatusName): void => {
	writeFileSync(
		join(directory, runtimePathOf(directory)),
		runtimeTextOf(name, {
			worker_id: lastWorkerIdOf(directory),
			visible_at: visibleAt,
		}),
	);
};

export const otherId = (id: string): string =>
	`${id.slice(0, -1)}${id.endsWith("0") ? "1" : "0"}`;

export const idOf = (path: string): string =>
	path
		.split("/")
		.filter((part) => part !== recordFile)
		.at(-1) ?? "";

export const accept = (result: Run): void => {
	assert.equal(result.status, 0, result.output);
	assert.ok(result.output.includes(acceptedOutput), result.output);
};

export const refuseEach = async (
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

export const acceptEach = async (
	example: string,
	acceptanceList: Acceptance[],
): Promise<void> => {
	const failureList = await Promise.all(
		acceptanceList.map(async (acceptance) => {
			const result = await validateAfter(example, acceptance.change);
			const isAccepted =
				result.status === 0 &&
				result.output.includes(acceptedOutput) &&
				(acceptance.shown?.test(result.output) ?? true) &&
				!(acceptance.hidden?.test(result.output) ?? false);
			return isAccepted ? [] : [`${acceptance.name}: ${result.output}`];
		}),
	);
	assert.deepEqual(failureList.flat(), []);
};

export const fileDirectoryOf = (directory: string): string =>
	join(directory, completedExecutionPath, "file");

export const keep: Change = [];

const measurementStart = "measurement:\n";
const frontmatterEnd = "---\n";

const dropMeasurement = (path: string): void => {
	const text = readFileSync(path, "utf8");
	const start = text.indexOf(measurementStart);
	if (start === -1) {
		return;
	}
	const end = text.indexOf(frontmatterEnd, start);
	writeFileSync(path, `${text.slice(0, start)}${text.slice(end)}`);
};

export const unmeasured: Change = {
	alter: (directory: string) => {
		for (const path of pathListOf(directory, "execution")) {
			dropMeasurement(join(directory, path));
		}
	},
};

export const running: Change = listOf(
	unmeasured,
	editExecution(endLine, ""),
	setStatus("executing"),
);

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
		`model: ${exampleModel}`,
		`revision: ${exampleRevision}`,
		"evidence: []",
		"---",
		"",
		"## Error",
		"",
	].join("\n");

const taskIdPrefix = "task_id: ";

export const writeExecution = (
	directory: string,
	draft: ExecutionDraft,
): void => {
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

export const severalTaskIdList = [
	"task_01M9AJMHTH987VSDP6R7FRKVP6",
	"task_01M9AJMHTSTP4MSNE988NTZ5J4",
	"task_01M9AJMHTT8M8WVHP59RGFHTC3",
];
export const severalExecutionIdList = [
	"execution_01M9AJMHTVJC1KTC3W3CMA2JED",
	"execution_01M9AJMHTXM09FX6HGNTWQ77XQ",
];

export const editSeveral = (table: string, position: number): RecordEdit => ({
	table,
	position,
	file: recordFile,
	from: "",
	to: "",
});
