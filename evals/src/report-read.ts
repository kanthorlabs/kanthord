import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { evidenceDefinition } from "@kanthord/contracts/src/v1/evidence.ts";
import {
	type Execution,
	executionDefinition,
} from "@kanthord/contracts/src/v1/execution.ts";
import { MissionErrorCode } from "@kanthord/contracts/src/v1/mission.ts";
import { readRecord } from "@kanthord/contracts/src/v1/record.ts";
import { taskDefinition } from "@kanthord/contracts/src/v1/task.ts";
import { z } from "zod";
import {
	Admission,
	type AdmissionResult,
	type Evaluation,
	Grade,
	GradeResult,
	modelDirectoryOf,
	UnpublishedChangeResult,
} from "./contract.ts";
import { errorCodeOf } from "./left-out.ts";
import { Cell } from "./report-contract.ts";

export interface VariantName {
	arm: string;
	model: string;
}

export interface ExecutionFact {
	result: GradeResult;
	code: string | undefined;
	cost: number;
	token: number;
	turn: number;
	durationMs: number;
	limit: "time" | "cost" | undefined;
	correction: CorrectionFact;
	signal: boolean;
	revision: string | undefined;
	cell: Cell | undefined;
	testPassed: number;
	testTotal: number;
}

export interface CorrectionFact {
	output: boolean;
	state: boolean;
}

export interface ScenarioFact {
	name: string;
	digest: string;
	image: string | undefined;
	admission: AdmissionResult;
	executionByVariant: Map<string, ExecutionFact[]>;
}

export interface RunFact {
	name: string;
	evaluation: Evaluation;
	scenarioList: ScenarioFact[];
}

interface SlotPlace {
	directory: string;
	grade: Grade;
}

interface ScenarioParams {
	run: string;
	name: string;
	evaluation: Evaluation;
}

const admissionFile = "admission.json";
const gradeFile = "grade.json";
const recordFile = "record.md";
const eventFile = "event.jsonl";
const signalTextList = ["datacurve-ai/deep-swe", "deepswe.datacurve.ai"];

const argumentKey = "args";

const ToolStartLine = z.looseObject({
	type: z.literal("tool_execution_start"),
	[argumentKey]: z
		.unknown()
		.refine((value) => value !== undefined && value !== null),
});

export const variantKeyOf = (variant: VariantName): string =>
	`${variant.arm}\n${variant.model}`;

export const variantListOf = (evaluation: Evaluation): VariantName[] =>
	evaluation.arm.flatMap((arm) =>
		evaluation.model.map((model) => ({ arm: arm.name, model })),
	);

const textOrUndefined = async (path: string): Promise<string | undefined> =>
	readFile(path, "utf8").catch(() => undefined);

const directoryNameListOf = async (path: string): Promise<string[]> =>
	(await readdir(path, { withFileTypes: true }).catch(() => []))
		.filter((entry) => entry.isDirectory())
		.map((entry) => entry.name)
		.sort();

const numberListIn = async (path: string): Promise<number[]> =>
	(await directoryNameListOf(path))
		.filter((name) => String(Number.parseInt(name, 10)) === name)
		.map(Number)
		.sort((left, right) => left - right);

const lineListOf = (text: string): unknown[] =>
	text.split("\n").flatMap((line) => {
		try {
			return [JSON.parse(line)];
		} catch {
			return [];
		}
	});

export const hasSignal = async (path: string): Promise<boolean> => {
	const text = (await textOrUndefined(z.parse(z.string(), path))) ?? "";
	return lineListOf(text).some((line) => {
		const parsed = ToolStartLine.safeParse(line);
		const argument = parsed.success
			? JSON.stringify(parsed.data[argumentKey])
			: "";
		return signalTextList.some((item) => argument.includes(item));
	});
};

const executionDirectoryOf = (directory: string, grade: Grade): string =>
	join(
		directory,
		"root",
		"task",
		grade.task_id ?? "",
		"execution",
		grade.execution_id ?? "",
	);

const executionOf = async (
	place: SlotPlace,
): Promise<Execution | undefined> => {
	const hasId = place.grade.execution_id !== undefined;
	const text = hasId
		? await textOrUndefined(
				join(executionDirectoryOf(place.directory, place.grade), recordFile),
			)
		: undefined;
	return text === undefined ? undefined : readRecord(executionDefinition, text);
};

const hasTaskVerification = async (place: SlotPlace): Promise<boolean> => {
	const text = await textOrUndefined(
		join(
			place.directory,
			"root",
			"task",
			place.grade.task_id ?? "",
			recordFile,
		),
	);
	return (
		text !== undefined &&
		readRecord(taskDefinition, text).verification.length > 0
	);
};

const exitCodeListOf = async (place: SlotPlace): Promise<number[]> => {
	const evidence = join(
		executionDirectoryOf(place.directory, place.grade),
		"evidence",
	);
	const roundList: number[][] = [];
	for (const name of await directoryNameListOf(evidence)) {
		const text = await textOrUndefined(join(evidence, name, recordFile));
		const verification =
			text === undefined
				? undefined
				: readRecord(evidenceDefinition, text).verification;
		if (verification !== undefined) {
			roundList[verification.round] = [
				...(roundList[verification.round] ?? []),
				verification.exit_code,
			];
		}
	}
	return roundList.at(-1) ?? [];
};

const isCounted = (result: GradeResult): boolean =>
	result !== GradeResult.leftOut;

const isDiagnosed = (grade: Grade): boolean =>
	grade.unpublished_change?.result !== UnpublishedChangeResult.error;

const hiddenOf = (grade: Grade, isVerified: boolean): string | undefined =>
	isVerified ? grade.result : grade.unpublished_change?.result;

const cellOf = async (place: SlotPlace): Promise<Cell | undefined> => {
	const grade = place.grade;
	const isCell =
		isCounted(grade.result) &&
		isDiagnosed(grade) &&
		(await hasTaskVerification(place));
	if (!isCell) {
		return undefined;
	}
	const exitCodeList = await exitCodeListOf(place);
	if (exitCodeList.length === 0) {
		return Cell.unverified;
	}
	const isVerified = exitCodeList.every((code) => code === 0);
	const cellByHidden: Record<string, Cell> = isVerified
		? { [GradeResult.passed]: Cell.aligned, [GradeResult.failed]: Cell.weak }
		: {
				[UnpublishedChangeResult.passed]: Cell.strict,
				[UnpublishedChangeResult.failed]: Cell.missed,
			};
	return cellByHidden[hiddenOf(grade, isVerified) ?? ""] ?? Cell.unverified;
};

const limitOf = (code: string | undefined): ExecutionFact["limit"] => {
	const limitByCode: Record<string, ExecutionFact["limit"]> = {
		[MissionErrorCode.executionLimitTime]: "time",
		[MissionErrorCode.executionLimitCost]: "cost",
	};
	return code === undefined ? undefined : limitByCode[code];
};

const testCountOf = (grade: Grade, result: string): number =>
	[
		...Object.values(grade.fail_to_pass ?? {}),
		...Object.values(grade.pass_to_pass ?? {}),
	].filter((item) => result === "" || item === result).length;

const codeOf = (grade: Grade, execution: Execution | undefined) =>
	grade.result === GradeResult.leftOut
		? grade.error
		: (errorCodeOf(execution?.error ?? null) ??
			grade.unpublished_change?.error);

const factOf = async (place: SlotPlace): Promise<ExecutionFact> => {
	const grade = place.grade;
	const execution = await executionOf(place);
	const llm = execution?.measurement?.llm;
	const recordCode = errorCodeOf(execution?.error ?? null);
	const eventPath = join(
		place.directory,
		"client",
		"execution",
		grade.execution_id ?? "",
		eventFile,
	);
	return {
		result: grade.result,
		code: codeOf(grade, execution),
		cost: llm?.cost ?? 0,
		token:
			(llm?.input ?? 0) +
			(llm?.output ?? 0) +
			(llm?.cache_read ?? 0) +
			(llm?.cache_write ?? 0),
		turn: llm?.turn ?? 0,
		durationMs: (execution?.ended_at ?? 0) - (execution?.started_at ?? 0),
		limit: limitOf(recordCode),
		correction: {
			output: (execution?.measurement?.correction?.output ?? 0) > 0,
			state: (execution?.measurement?.correction?.state ?? 0) > 0,
		},
		signal: grade.execution_id !== undefined && (await hasSignal(eventPath)),
		revision: execution?.revision,
		cell: await cellOf(place),
		testPassed: testCountOf(grade, "passed"),
		testTotal: testCountOf(grade, ""),
	};
};

const variantFactListOf = async (
	directory: string,
): Promise<ExecutionFact[]> => {
	const factList: ExecutionFact[] = [];
	for (const number of await numberListIn(directory)) {
		const slot = join(directory, String(number));
		const text = await textOrUndefined(join(slot, gradeFile));
		if (text !== undefined) {
			factList.push(
				await factOf({ directory: slot, grade: Grade.parse(JSON.parse(text)) }),
			);
		}
	}
	return factList;
};

const scenarioOf = async (
	params: ScenarioParams,
): Promise<ScenarioFact | undefined> => {
	const directory = join(params.run, params.name);
	const text = await textOrUndefined(join(directory, admissionFile));
	if (text === undefined) {
		return undefined;
	}
	const admission = Admission.parse(JSON.parse(text));
	const executionByVariant = new Map<string, ExecutionFact[]>();
	for (const variant of variantListOf(params.evaluation)) {
		executionByVariant.set(
			variantKeyOf(variant),
			await variantFactListOf(
				join(directory, variant.arm, modelDirectoryOf(variant.model)),
			),
		);
	}
	return {
		name: admission.scenario,
		digest: admission.digest,
		image: admission.image,
		admission: admission.result,
		executionByVariant,
	};
};

export const readRun = async (
	run: string,
	evaluation: Evaluation,
): Promise<ScenarioFact[]> => {
	const directory = z.parse(z.string(), run);
	const scenarioList: ScenarioFact[] = [];
	for (const name of await directoryNameListOf(directory)) {
		const scenario = await scenarioOf({ run: directory, name, evaluation });
		scenarioList.push(...(scenario === undefined ? [] : [scenario]));
	}
	return scenarioList;
};
