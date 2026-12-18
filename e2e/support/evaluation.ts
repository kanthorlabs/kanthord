import {
	cpSync,
	existsSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	renameSync,
	writeFileSync,
} from "node:fs";
import { join } from "node:path";
import {
	type AgentProcess,
	endOf,
	podman,
	type Run,
	releasePathOf,
	repository,
	start,
	testImage,
	Wait,
} from "./agent.ts";
import { configOf, doneStep, outputStep } from "./client.ts";
import { git } from "./client-run.ts";
import { type HarborTask, writeImageFile } from "./harbor.ts";
import type { HeldSandbox, Step } from "./sandbox.ts";
import {
	editScenario,
	makeSource,
	referenceStepList,
	writeScenario,
} from "./scenario.ts";
import { completeLineListOf } from "./transcript.ts";

export interface EvaluationRunParams {
	file: string;
	client: string;
	directory: string;
	optionList?: string[];
}

export interface ResumeParams {
	run: string;
	client: string;
	optionList: string[];
}

export interface DeepsweSet {
	root: string;
	commit: string;
	imageFile: string;
}

export interface EvaluationRun {
	run: Run;
	directory: string;
}

export interface RecordParams {
	nameList: string[];
	requirement: string;
	worker: string;
	verification?: string[];
}

export interface SlotPlace {
	scenario: string;
	arm: string;
	model: string;
	number: number;
}

export interface UnpublishedChangeFile {
	result: string;
	commit: string;
	fail_to_pass?: Record<string, string>;
	pass_to_pass?: Record<string, string>;
	error?: string;
	started_at: number;
	ended_at: number;
}

export interface GradeFile {
	result: string;
	error?: string;
	commit?: string;
	task_id?: string;
	execution_id?: string;
	unpublished_change?: UnpublishedChangeFile;
}

export const evaluationCommand = join(
	repository,
	"evals",
	"src",
	"evaluation.ts",
);
export const sonnet = "anthropic/claude-sonnet-4-6:off";
export const opus = "anthropic/claude-opus-4-6:off";
export const recordRequirement =
	"Record requirement: `sumAll` of `src/sum-all.ts` adds each number of a list.";
export const executionStepList: Step[] = [
	...referenceStepList,
	outputStep,
	doneStep,
];
export const overloadStep: Step = { status: 529, error: "overloaded_error" };
export const overloadRunList: Step[] = Array.from(
	{ length: 4 },
	() => overloadStep,
);

const fastEnvironmentText = `FROM ${testImage}\nENTRYPOINT []\nRUN rm -rf /kanthord\n`;
const imageKindList = ["environment", "agent", "verifier"];

export const modelDirectoryOf = (model: string): string =>
	[...model]
		.map((character) =>
			"abcdefghijklmnopqrstuvwxyz0123456789.-".includes(character)
				? character
				: "-",
		)
		.join("");

export const makeSet = (directory: string, nameList: string[]): string => {
	const set = join(directory, "set");
	for (const name of nameList) {
		const source = makeSource(join(directory, `source-${name}`));
		const place = writeScenario(set, source);
		editScenario(place, { "environment/Containerfile": fastEnvironmentText });
		renameSync(place.path, join(set, name));
	}
	return set;
};

const recordTextOf = (params: RecordParams): string =>
	[
		"---",
		"version: 1",
		"name: Add the sum of a list",
		"label:",
		`  worker: ${params.worker}`,
		...((params.verification ?? []).length === 0
			? ["verification: []"]
			: [
					"verification:",
					...(params.verification ?? []).map((command) => `  - '${command}'`),
				]),
		"---",
		"",
		"## Requirement",
		"",
		params.requirement,
		"",
		"## Criterion",
		"",
		"`sum` of `src/sum.ts` keeps its behaviour.",
		"",
	].join("\n");

export const makeRecord = (directory: string, params: RecordParams): string => {
	const record = join(directory, "record");
	for (const name of params.nameList) {
		mkdirSync(join(record, name), { recursive: true });
		writeFileSync(join(record, name, "task.md"), recordTextOf(params));
	}
	return record;
};

export const writeJson = (path: string, value: unknown): string => {
	writeFileSync(path, `${JSON.stringify(value, null, "\t")}\n`);
	return path;
};

export const clientFileOf = (sandbox: HeldSandbox): string =>
	writeJson(
		join(sandbox.directory, "client.json"),
		JSON.parse(configOf({ network: sandbox.network, fake: sandbox.fake })),
	);

export const runDirectoryIn = (directory: string): string => {
	const nameList = existsSync(directory) ? readdirSync(directory) : [];
	return join(directory, nameList[0] ?? "");
};

export const startEvaluation = (params: EvaluationRunParams): AgentProcess =>
	start(evaluationCommand, [
		params.file,
		"--client",
		params.client,
		"--directory",
		params.directory,
		...(params.optionList ?? []),
	]);

export const runEvaluation = async (
	params: EvaluationRunParams,
): Promise<EvaluationRun> => {
	const run = await endOf(startEvaluation(params));
	return { run, directory: runDirectoryIn(params.directory) };
};

export const resumeEvaluation = (params: ResumeParams): Promise<Run> =>
	endOf(
		start(evaluationCommand, [
			"--resume",
			params.run,
			"--client",
			params.client,
			...params.optionList,
		]),
	);

export const makeDeepsweSet = (
	directory: string,
	taskList: HarborTask[],
): DeepsweSet => {
	const root = join(directory, "deepswe-set");
	const work = join(root, "work");
	for (const task of taskList) {
		cpSync(task.path, join(work, "tasks", task.id), { recursive: true });
	}
	git(["-C", work, "init", "--quiet"]);
	git(["-C", work, "add", "-A"]);
	git(["-C", work, "commit", "--quiet", "--message", "tasks"]);
	const commit = git(["-C", work, "rev-parse", "HEAD"]).trim();
	renameSync(work, join(root, commit));
	const imageFile = join(directory, "deepswe-image.json");
	writeImageFile(imageFile, {
		commit,
		image: Object.fromEntries(taskList.map((task) => [task.id, task.digest])),
	});
	return { root, commit, imageFile };
};

export const slotDirectoryOf = (run: string, place: SlotPlace): string =>
	join(
		run,
		place.scenario,
		place.arm,
		modelDirectoryOf(place.model),
		String(place.number),
	);

export const gradeIn = (directory: string): GradeFile =>
	JSON.parse(readFileSync(join(directory, "grade.json"), "utf8"));

export const errorLineOf = (run: Run): string =>
	run.stderr.split("\n").find((line) => line.startsWith("error.")) ?? "";

export const modelOfRequestList = (logPath: string): string[] =>
	completeLineListOf(readFileSync(logPath, "utf8")).map(
		(line) => JSON.parse(line).model,
	);

export const scenarioImageListOf = (nameList: string[]): string[] =>
	nameList.flatMap((name) =>
		imageKindList.map((kind) => `kanthord-scenario-${name}-${kind}`),
	);

export const removeScenarioImage = async (
	nameList: string[],
): Promise<void> => {
	await podman([
		"rmi",
		"--force",
		"--ignore",
		...scenarioImageListOf(nameList),
	]);
};

export interface HoldParams {
	directory: string;
	source: AgentProcess;
	expectedList: number[];
	network: string;
}

export const holdMarker = "/output/hold";

const entryListIn = (directory: string): string[] => {
	try {
		return readdirSync(directory, { recursive: true, encoding: "utf8" });
	} catch {
		return [];
	}
};

const holdListIn = (directory: string): string[] =>
	entryListIn(directory)
		.filter((path) => path.endsWith("/output/hold"))
		.map((path) => join(directory, path));

export const agentContainerCountOf = async (network: string): Promise<number> =>
	(
		await podman([
			"ps",
			"--filter",
			`network=${network}`,
			"--format",
			"{{.Names}}",
		])
	).stdout
		.split("\n")
		.filter((name) => name.startsWith("execution-")).length;

interface HeldParams {
	directory: string;
	releasedSet: Set<string>;
	expected: number;
	wait: Wait;
}

const heldListOf = (params: HeldParams): string[] =>
	holdListIn(params.directory).filter((path) => !params.releasedSet.has(path));

const waitForHeld = async (params: HeldParams): Promise<string[]> => {
	while (heldListOf(params).length < params.expected) {
		await params.wait.next();
	}
	return heldListOf(params);
};

const release = (heldList: string[], releasedSet: Set<string>): void => {
	for (const path of heldList) {
		releasedSet.add(path);
		writeFileSync(releasePathOf(path), "");
	}
};

export interface HoldWaitParams {
	directory: string;
	source: AgentProcess;
	expected: number;
}

export const waitForHold = (params: HoldWaitParams): Promise<string[]> =>
	waitForHeld({
		directory: params.directory,
		releasedSet: new Set(),
		expected: params.expected,
		wait: new Wait({ source: params.source }),
	});

export const releaseHold = async (params: HoldParams): Promise<number[]> => {
	const wait = new Wait({ source: params.source });
	const releasedSet = new Set<string>();
	const containerCountList: number[] = [];
	for (const expected of params.expectedList) {
		const heldList = await waitForHeld({
			directory: params.directory,
			releasedSet,
			expected,
			wait,
		});
		containerCountList.push(await agentContainerCountOf(params.network));
		release(heldList, releasedSet);
	}
	return containerCountList;
};
