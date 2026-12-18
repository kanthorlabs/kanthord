import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { endOf, type Run, repository, start } from "./agent.ts";
import { modelDirectoryOf } from "./evaluation.ts";

export interface CorrectionDraft {
	output: number;
	state: number;
}

export interface VerificationDraft {
	command: string;
	exitCode: number;
	round: number;
}

export interface ExecutionDraft {
	result: "passed" | "failed" | "unpublished" | "left_out";
	error?: string;
	recordError?: string;
	hasRecord?: boolean;
	cost?: number;
	turn?: number;
	token?: number;
	durationMs?: number;
	revision?: string;
	correction?: CorrectionDraft;
	eventLineList?: string[];
	taskVerification?: string[];
	verification?: VerificationDraft[];
	taskName?: string;
	testPassed?: number;
	testFailed?: number;
}

export interface VariantDraft {
	arm: string;
	model: string;
	executionList: ExecutionDraft[];
}

export interface ScenarioDraft {
	name: string;
	digest: string;
	admission: "admitted" | "refused";
	image?: string;
	variantList: VariantDraft[];
}

export interface RunDraft {
	name: string;
	set: Record<string, unknown>;
	armList: Record<string, unknown>[];
	modelList: string[];
	repetition: number;
	scenarioList: ScenarioDraft[];
}

interface SlotParams {
	scenario: ScenarioDraft;
	execution: ExecutionDraft;
	model: string;
}

interface IdPair {
	taskId: string;
	executionId: string;
}

interface RecordParams {
	slot: string;
	pair: IdPair;
	draft: SlotParams;
}

interface EvidenceParams {
	evidenceId: string;
	executionId: string;
	verification: VerificationDraft;
}

interface ExecutionTextParams {
	pair: IdPair;
	draft: SlotParams;
	evidenceIdList: string[];
}

export interface VariantSide {
	arm: string;
	model: string;
}

export interface ReportVariant {
	arm: string;
	model: string;
	revision: string[];
	marked: boolean;
	count: Record<string, number>;
	pass_rate?: number;
	pass_rate_low?: number;
	pass_rate_high?: number;
	reason: Record<string, number>;
	middle?: Record<string, number>;
	limit: Record<string, number>;
	correction: Record<string, Record<string, number>>;
	signal: number;
	cost: number;
	cell?: Record<string, number>;
	agreement?: number;
	agreement_low?: number;
	agreement_high?: number;
}

export interface ReportSide {
	arm: string;
	model: string;
	run: string;
}

export interface ReportRatio {
	variant: ReportSide;
	anchor: ReportSide;
	scenario: number;
	ratio?: number;
	low?: number;
	high?: number;
	lower_edge: string;
	upper_edge: string;
}

export interface ReportGain {
	before: ReportSide;
	after: ReportSide;
	scenario: number;
	gain: number;
	low: number;
	high: number;
	word: string;
}

export interface ReportAgreement {
	first: ReportSide;
	second: ReportSide;
	scenario: number;
	agreement: number;
	low: number;
	high: number;
}

export interface ReportScenarioVariant {
	arm: string;
	model: string;
	count: Record<string, number>;
	test: Record<string, number>;
	cell?: Record<string, number>;
	word?: string;
}

export interface ReportScenario {
	scenario: string;
	digest: string;
	image?: string;
	admission: string;
	record: Record<string, string>;
	variant: ReportScenarioVariant[];
}

export interface ReportFile {
	version: number;
	run: string;
	against?: string;
	set: Record<string, unknown>;
	variant: ReportVariant[];
	ratio: ReportRatio[];
	gain: ReportGain[];
	agreement: ReportAgreement[];
	scenario?: ReportScenario[];
}

export const reportCommand = join(repository, "evals", "src", "report.ts");
export const startedAt = 1_797_567_000_000;
export const cleanRevision = "a".repeat(40);
export const digestOf = (character: string): string =>
	`sha256:${character.repeat(64)}`;

let idCount = 0;

export const idOf = (entity: string): string => {
	idCount += 1;
	return `${entity}_01${String(idCount).padStart(24, "0")}`;
};

const measurementLineListOf = (execution: ExecutionDraft): string[] => [
	"measurement:",
	"  llm:",
	`    input: ${execution.token ?? 0}`,
	"    output: 0",
	"    cache_read: 0",
	"    cache_write: 0",
	`    cost: ${execution.cost ?? 0}`,
	`    turn: ${execution.turn ?? 0}`,
	"  correction:",
	`    output: ${execution.correction?.output ?? 0}`,
	`    state: ${execution.correction?.state ?? 0}`,
];

const listLineListOf = (key: string, itemList: string[]): string[] =>
	itemList.length === 0
		? [`${key}: []`]
		: [`${key}:`, ...itemList.map((item) => `  - '${item}'`)];

const errorSectionOf = (text: string | undefined): string =>
	text === undefined ? "## Error\n" : `## Error\n\n${text}\n`;

const taskTextOf = (taskId: string, execution: ExecutionDraft): string =>
	[
		"---",
		"version: 1",
		`id: ${taskId}`,
		`name: ${execution.taskName ?? "Add the sum of a list"}`,
		"label:",
		"  worker: coder",
		...listLineListOf("verification", execution.taskVerification ?? []),
		"---",
		"",
		"## Requirement",
		"",
		"Add the sum of a list.",
		"",
		"## Criterion",
		"",
		"The sum keeps its behaviour.",
		"",
	].join("\n");

const evidenceTextOf = ({
	evidenceId,
	executionId,
	verification,
}: EvidenceParams): string =>
	[
		"---",
		"version: 1",
		`id: ${evidenceId}`,
		`execution_id: ${executionId}`,
		`name: Verification ${verification.round} ${verification.command}`,
		"verification:",
		`  command: '${verification.command}'`,
		`  exit_code: ${verification.exitCode}`,
		"  duration_ms: 10",
		`  round: ${verification.round}`,
		"---",
		"",
		"## Content",
		"",
	].join("\n");

const executionTextOf = ({
	pair,
	draft,
	evidenceIdList,
}: ExecutionTextParams): string =>
	[
		"---",
		"version: 1",
		`id: ${pair.executionId}`,
		`task_id: ${pair.taskId}`,
		`worker_id: ${idOf("worker")}`,
		"platform: container",
		`model: ${draft.model}`,
		`revision: ${draft.execution.revision ?? cleanRevision}`,
		`started_at: ${startedAt}`,
		`ended_at: ${startedAt + (draft.execution.durationMs ?? 0)}`,
		...listLineListOf("evidence", evidenceIdList),
		...measurementLineListOf(draft.execution),
		"---",
		"",
		errorSectionOf(draft.execution.recordError),
	].join("\n");

const writeRecord = (params: RecordParams): void => {
	const { slot, pair, draft } = params;
	const task = join(slot, "root", "task", pair.taskId);
	const execution = join(task, "execution", pair.executionId);
	mkdirSync(execution, { recursive: true });
	writeFileSync(
		join(task, "record.md"),
		taskTextOf(pair.taskId, draft.execution),
	);
	const verificationList = draft.execution.verification ?? [];
	const evidenceIdList = verificationList.map(() => idOf("evidence"));
	for (const [position, verification] of verificationList.entries()) {
		const evidenceId = evidenceIdList[position] ?? "";
		mkdirSync(join(execution, "evidence", evidenceId), { recursive: true });
		writeFileSync(
			join(execution, "evidence", evidenceId, "record.md"),
			evidenceTextOf({
				evidenceId,
				executionId: pair.executionId,
				verification,
			}),
		);
	}
	writeFileSync(
		join(execution, "record.md"),
		executionTextOf({ pair, draft, evidenceIdList }),
	);
	const event = join(slot, "client", "execution", pair.executionId);
	mkdirSync(event, { recursive: true });
	writeFileSync(
		join(event, "event.jsonl"),
		(draft.execution.eventLineList ?? []).map((line) => `${line}\n`).join(""),
	);
};

const testMapOf = (passed: number, failed: number): Record<string, string> =>
	Object.fromEntries([
		...Array.from({ length: passed }, (_, position) => [
			`passes ${position}`,
			"passed",
		]),
		...Array.from({ length: failed }, (_, position) => [
			`fails ${position}`,
			"failed",
		]),
	]);

const gradeOf = (
	draft: SlotParams,
	pair: IdPair | undefined,
): Record<string, unknown> => {
	const execution = draft.execution;
	const isRun = execution.result === "passed" || execution.result === "failed";
	return {
		version: 1,
		scenario: draft.scenario.name,
		digest: draft.scenario.digest,
		...(pair === undefined
			? {}
			: { task_id: pair.taskId, execution_id: pair.executionId }),
		result: execution.result,
		...(execution.error === undefined ? {} : { error: execution.error }),
		...(isRun
			? {
					commit: "b".repeat(40),
					fail_to_pass: testMapOf(execution.testPassed ?? 1, 0),
					pass_to_pass: testMapOf(0, execution.testFailed ?? 0),
					started_at: startedAt,
					ended_at: startedAt + 10,
				}
			: {}),
	};
};

const writeSlot = (slot: string, draft: SlotParams): void => {
	mkdirSync(slot, { recursive: true });
	const hasRecord = draft.execution.hasRecord ?? true;
	const pair = hasRecord
		? { taskId: idOf("task"), executionId: idOf("execution") }
		: undefined;
	if (pair !== undefined) {
		writeRecord({ slot, pair, draft });
	}
	writeJson(join(slot, "grade.json"), gradeOf(draft, pair));
};

export const writeJson = (path: string, value: unknown): string => {
	writeFileSync(path, `${JSON.stringify(value, null, "\t")}\n`);
	return path;
};

interface VariantParams {
	scenario: ScenarioDraft;
	variant: VariantDraft;
}

const writeVariant = (directory: string, params: VariantParams): void => {
	const { scenario, variant } = params;
	for (const [position, execution] of variant.executionList.entries()) {
		writeSlot(
			join(
				directory,
				variant.arm,
				modelDirectoryOf(variant.model),
				String(position + 1),
			),
			{ scenario, execution, model: variant.model },
		);
	}
};

const writeScenario = (run: string, scenario: ScenarioDraft): void => {
	const directory = join(run, scenario.name);
	mkdirSync(directory, { recursive: true });
	writeJson(join(directory, "admission.json"), {
		version: 1,
		scenario: scenario.name,
		digest: scenario.digest,
		result: scenario.admission,
		run: [],
		...(scenario.admission === "refused"
			? { error: "error.scenario.admission.refused" }
			: {}),
		...(scenario.image === undefined ? {} : { image: scenario.image }),
	});
	for (const variant of scenario.variantList) {
		writeVariant(directory, { scenario, variant });
	}
};

export const writeRun = (directory: string, draft: RunDraft): string => {
	const run = join(directory, draft.name);
	mkdirSync(run, { recursive: true });
	writeJson(join(run, "evaluation.json"), {
		version: 1,
		set: draft.set,
		arm: draft.armList,
		model: draft.modelList,
		repetition: draft.repetition,
		cost_limit_usd: 999,
		concurrency: 1,
	});
	for (const scenario of draft.scenarioList) {
		writeScenario(run, scenario);
	}
	return run;
};

export const runReport = (argumentList: string[]): Promise<Run> =>
	endOf(start(reportCommand, argumentList));

export const reportIn = (run: string): ReportFile =>
	JSON.parse(readFileSync(join(run, "report.json"), "utf8"));

export const variantIn = (
	report: ReportFile,
	side: VariantSide,
): ReportVariant => {
	const found = report.variant.find(
		(item) => item.arm === side.arm && item.model === side.model,
	);
	if (found === undefined) {
		throw new Error(`no variant ${side.arm} ${side.model}`);
	}
	return found;
};
