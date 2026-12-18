import { z } from "zod";
import {
	AdmissionResult,
	ArmFormatKind,
	type Evaluation,
	GradeResult,
} from "./contract.ts";
import {
	type CellCount,
	type Report,
	ReportError,
	ReportErrorCode,
} from "./report-contract.ts";
import type { Tally } from "./report-draw.ts";
import {
	type ExecutionFact,
	type ScenarioFact,
	type VariantName,
	variantKeyOf,
	variantListOf,
} from "./report-read.ts";

export interface SideEntry extends Tally {
	name: string;
	cell: CellCount | undefined;
}

export interface Side {
	run: string;
	variantList: VariantName[];
	recordByArm: Map<string, Record<string, string>>;
	entryByVariant: Map<string, Map<string, SideEntry>>;
}

export interface RunSideParams {
	run: string;
	evaluation: Evaluation;
	scenarioList: ScenarioFact[];
}

export interface SharedParams {
	first: Side;
	firstVariant: VariantName;
	second: Side;
	secondVariant: VariantName;
}

export interface SharedEntry {
	first: SideEntry;
	second: SideEntry;
}

export const scenarioKeyOf = (name: string, digest: string): string =>
	`${name}\n${digest}`;

export const emptyCellCount = (): CellCount => ({
	aligned: 0,
	weak: 0,
	strict: 0,
	missed: 0,
	unverified: 0,
});

export const cellCountOf = (
	factList: ExecutionFact[],
): CellCount | undefined => {
	const cellList = factList.flatMap((fact) =>
		fact.cell === undefined ? [] : [fact.cell],
	);
	if (cellList.length === 0) {
		return undefined;
	}
	const count = emptyCellCount();
	for (const cell of cellList) {
		count[cell] += 1;
	}
	return count;
};

export const isCountedFact = (fact: ExecutionFact): boolean =>
	fact.result !== GradeResult.leftOut;

const entryOfFact = (name: string, factList: ExecutionFact[]): SideEntry => {
	const countedList = factList.filter(isCountedFact);
	return {
		name,
		passed: countedList.filter((fact) => fact.result === GradeResult.passed)
			.length,
		counted: countedList.length,
		cell: cellCountOf(countedList),
	};
};

export const recordByArmOf = (
	evaluation: Evaluation,
): Map<string, Record<string, string>> =>
	new Map(
		z
			.parse(z.custom<Evaluation>(), evaluation)
			.arm.flatMap((arm) =>
				arm.format.kind === ArmFormatKind.record
					? [[arm.name, arm.format.digest ?? {}] as const]
					: [],
			),
	);

export const sideOfRun = (params: RunSideParams): Side => {
	const input = z.parse(z.custom<RunSideParams>(), params);
	const variantList = variantListOf(input.evaluation);
	const admittedList = input.scenarioList.filter(
		(scenario) => scenario.admission === AdmissionResult.admitted,
	);
	const entryByVariant = new Map(
		variantList.map((variant) => {
			const key = variantKeyOf(variant);
			const entryList = admittedList
				.map((scenario) => ({
					key: scenarioKeyOf(scenario.name, scenario.digest),
					entry: entryOfFact(
						scenario.name,
						scenario.executionByVariant.get(key) ?? [],
					),
				}))
				.filter((item) => item.entry.counted > 0);
			return [
				key,
				new Map(entryList.map((item) => [item.key, item.entry])),
			] as const;
		}),
	);
	return {
		run: input.run,
		variantList,
		recordByArm: recordByArmOf(input.evaluation),
		entryByVariant,
	};
};

const entryListOfRow = (
	row: NonNullable<Report["scenario"]>[number],
): [string, string, SideEntry][] =>
	row.admission === AdmissionResult.admitted
		? row.variant.map((variant) => [
				variantKeyOf(variant),
				scenarioKeyOf(row.scenario, row.digest),
				{
					name: row.scenario,
					passed: variant.count.passed,
					counted:
						variant.count.passed +
						variant.count.failed +
						variant.count.unpublished,
					cell: variant.cell,
				},
			])
		: [];

export const sideOfReport = (report: Report, path: string): Side => {
	const input = z.parse(z.custom<Report>(), report);
	if (input.scenario === undefined) {
		throw new ReportError(ReportErrorCode.scenarioMissing, {
			detail: { path },
		});
	}
	const entryByVariant = new Map<string, Map<string, SideEntry>>();
	const recordByArm = new Map<string, Record<string, string>>();
	const recordList = input.scenario.flatMap((row) =>
		Object.entries(row.record).map(([arm, digest]) => ({
			arm,
			name: row.scenario,
			digest,
		})),
	);
	for (const record of recordList) {
		recordByArm.set(record.arm, {
			...recordByArm.get(record.arm),
			[record.name]: record.digest,
		});
	}
	for (const [variant, scenario, entry] of input.scenario.flatMap(
		entryListOfRow,
	)) {
		const entryMap = entryByVariant.get(variant) ?? new Map();
		entryByVariant.set(variant, entryMap.set(scenario, entry));
	}
	return {
		run: input.run,
		variantList: input.variant.map((variant) => ({
			arm: variant.arm,
			model: variant.model,
		})),
		recordByArm,
		entryByVariant: new Map(
			[...entryByVariant].map(([key, entryMap]) => [
				key,
				new Map([...entryMap].filter(([, entry]) => entry.counted > 0)),
			]),
		),
	};
};

const isSameRecord = (name: string, params: SharedParams): boolean => {
	const isSameArm = params.firstVariant.arm === params.secondVariant.arm;
	const first = params.first.recordByArm.get(params.firstVariant.arm)?.[name];
	const second = params.second.recordByArm.get(params.secondVariant.arm)?.[
		name
	];
	return !isSameArm || first === second;
};

const sharedOf = (key: string, params: SharedParams): SharedEntry[] => {
	const first = params.first.entryByVariant
		.get(variantKeyOf(params.firstVariant))
		?.get(key);
	const second = params.second.entryByVariant
		.get(variantKeyOf(params.secondVariant))
		?.get(key);
	const isShared =
		first !== undefined &&
		second !== undefined &&
		isSameRecord(first.name, params);
	return isShared ? [{ first, second }] : [];
};

export const sharedEntryListOf = (params: SharedParams): SharedEntry[] => {
	const input = z.parse(z.custom<SharedParams>(), params);
	const firstMap =
		input.first.entryByVariant.get(variantKeyOf(input.firstVariant)) ??
		new Map<string, SideEntry>();
	return [...firstMap.keys()].flatMap((key) => sharedOf(key, input));
};

export const sharedEntryAt = (
	key: string,
	params: SharedParams,
): SharedEntry | undefined =>
	sharedOf(
		z.parse(z.string(), key),
		z.parse(z.custom<SharedParams>(), params),
	)[0];

export const hasVariant = (side: Side, variant: VariantName): boolean =>
	side.variantList.some(
		(item) => item.arm === variant.arm && item.model === variant.model,
	);
