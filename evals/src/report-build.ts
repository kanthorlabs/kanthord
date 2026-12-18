import {
	dirtySuffix,
	unknownRevision,
} from "@kanthord/contracts/src/v1/execution.ts";
import { z } from "zod";
import {
	AdmissionResult,
	ArmFormatKind,
	type Evaluation,
	GradeResult,
	SetKind,
} from "./contract.ts";
import {
	type AnchorParams,
	agreementListOf,
	gainListOf,
	ratioListOf,
	roundOf,
	variantAgreementOf,
} from "./report-compare.ts";
import {
	type Middle,
	Report,
	type ResultCount,
	type ScenarioReport,
	type ScenarioVariantReport,
	type ScenarioWord,
	type VariantReport,
} from "./report-contract.ts";
import { rateRangeOf } from "./report-draw.ts";
import {
	type ExecutionFact,
	type ScenarioFact,
	type VariantName,
	variantKeyOf,
	variantListOf,
} from "./report-read.ts";
import {
	cellCountOf,
	isCountedFact,
	type Side,
	scenarioKeyOf,
	sharedEntryAt,
	sideOfRun,
} from "./report-side.ts";

export interface BuildParams {
	run: string;
	evaluation: Evaluation;
	scenarioList: ScenarioFact[];
	against: Side | undefined;
	anchor: AnchorParams | undefined;
}

interface RowParams {
	build: BuildParams;
	side: Side;
}

interface WordParams {
	side: Side;
	against: Side;
	variant: VariantName;
	scenario: ScenarioFact;
}

const resultCountOf = (factList: ExecutionFact[]): ResultCount => ({
	passed: factList.filter((fact) => fact.result === GradeResult.passed).length,
	failed: factList.filter((fact) => fact.result === GradeResult.failed).length,
	unpublished: factList.filter(
		(fact) => fact.result === GradeResult.unpublished,
	).length,
	left_out: factList.filter((fact) => fact.result === GradeResult.leftOut)
		.length,
});

const middleOf = (valueList: number[]): number => {
	const sorted = [...valueList].sort((left, right) => left - right);
	const half = Math.floor(sorted.length / 2);
	return sorted.length % 2 === 1
		? (sorted[half] ?? 0)
		: ((sorted[half - 1] ?? 0) + (sorted[half] ?? 0)) / 2;
};

const middleReportOf = (factList: ExecutionFact[]): Middle | undefined => {
	const passedList = factList.filter(
		(fact) => fact.result === GradeResult.passed,
	);
	return passedList.length === 0
		? undefined
		: {
				cost: roundOf(middleOf(passedList.map((fact) => fact.cost))),
				token: roundOf(middleOf(passedList.map((fact) => fact.token))),
				turn: roundOf(middleOf(passedList.map((fact) => fact.turn))),
				duration_ms: roundOf(
					middleOf(passedList.map((fact) => fact.durationMs)),
				),
			};
};

const reasonOf = (factList: ExecutionFact[]): Record<string, number> => {
	const reason: Record<string, number> = {};
	for (const fact of factList) {
		const isReason =
			fact.code !== undefined &&
			(fact.result === GradeResult.unpublished ||
				fact.result === GradeResult.leftOut);
		if (isReason) {
			reason[fact.code ?? ""] = (reason[fact.code ?? ""] ?? 0) + 1;
		}
	}
	return Object.fromEntries(
		Object.entries(reason).sort(([left], [right]) => left.localeCompare(right)),
	);
};

const correctionPartOf = (factList: ExecutionFact[]) => ({
	count: factList.length,
	passed: factList.filter((fact) => fact.result === GradeResult.passed).length,
});

const revisionListOf = (factList: ExecutionFact[]): string[] =>
	[
		...new Set(
			factList.flatMap((fact) =>
				fact.revision === undefined ? [] : [fact.revision],
			),
		),
	].sort();

const isMarked = (revisionList: string[]): boolean =>
	revisionList.length > 1 ||
	revisionList.some(
		(revision) =>
			revision === unknownRevision || revision.endsWith(dirtySuffix),
	);

const factListOf = (
	scenarioList: ScenarioFact[],
	variant: VariantName,
): ExecutionFact[] =>
	scenarioList
		.filter((scenario) => scenario.admission === AdmissionResult.admitted)
		.flatMap(
			(scenario) =>
				scenario.executionByVariant.get(variantKeyOf(variant)) ?? [],
		);

const variantReportOf = (
	variant: VariantName,
	params: RowParams,
): VariantReport => {
	const factList = factListOf(params.build.scenarioList, variant);
	const countedList = factList.filter(isCountedFact);
	const tallyList = [
		...(
			params.side.entryByVariant.get(variantKeyOf(variant)) ?? new Map()
		).values(),
	];
	const count = resultCountOf(factList);
	const isRated = countedList.length > 0;
	const range = isRated ? rateRangeOf(tallyList) : undefined;
	const revisionList = revisionListOf(factList);
	const cell = cellCountOf(countedList);
	const agreement = variantAgreementOf(params.side, variant);
	return {
		arm: variant.arm,
		model: variant.model,
		revision: revisionList,
		marked: isMarked(revisionList),
		count,
		pass_rate: isRated ? roundOf(count.passed / countedList.length) : undefined,
		pass_rate_low: range ? roundOf(range.low ?? 0) : undefined,
		pass_rate_high: range ? roundOf(range.high ?? 1) : undefined,
		reason: reasonOf(factList),
		middle: middleReportOf(factList),
		limit: {
			time: factList.filter((fact) => fact.limit === "time").length,
			cost: factList.filter((fact) => fact.limit === "cost").length,
		},
		correction: {
			output: correctionPartOf(
				countedList.filter((fact) => fact.correction.output),
			),
			state: correctionPartOf(
				countedList.filter((fact) => fact.correction.state),
			),
		},
		signal: factList.filter((fact) => fact.signal).length,
		cost: roundOf(factList.reduce((total, fact) => total + fact.cost, 0)),
		cell,
		agreement: agreement?.agreement,
		agreement_low: agreement?.low,
		agreement_high: agreement?.high,
	};
};

const wordOf = (params: WordParams): ScenarioWord | undefined => {
	const shared = sharedEntryAt(
		scenarioKeyOf(params.scenario.name, params.scenario.digest),
		{
			first: params.against,
			firstVariant: params.variant,
			second: params.side,
			secondVariant: params.variant,
		},
	);
	if (shared === undefined) {
		return undefined;
	}
	if (shared.second.passed === shared.first.passed) {
		return "same";
	}
	return shared.second.passed > shared.first.passed ? "better" : "worse";
};

const scenarioVariantOf = (
	scenario: ScenarioFact,
	params: RowParams,
): ScenarioVariantReport[] =>
	variantListOf(params.build.evaluation).map((variant) => {
		const against = params.build.against;
		const factList =
			scenario.admission === AdmissionResult.admitted
				? (scenario.executionByVariant.get(variantKeyOf(variant)) ?? [])
				: [];
		const count = resultCountOf(factList);
		return {
			arm: variant.arm,
			model: variant.model,
			count,
			test: {
				passed: factList.reduce((total, fact) => total + fact.testPassed, 0),
				total: factList.reduce((total, fact) => total + fact.testTotal, 0),
			},
			cell: cellCountOf(factList.filter(isCountedFact)),
			word:
				against === undefined
					? undefined
					: wordOf({ side: params.side, against, variant, scenario }),
		};
	});

const recordOf = (
	evaluation: Evaluation,
	name: string,
): Record<string, string> =>
	Object.fromEntries(
		evaluation.arm.flatMap((arm) => {
			const digest =
				arm.format.kind === ArmFormatKind.record
					? arm.format.digest?.[name]
					: undefined;
			return digest === undefined ? [] : [[arm.name, digest]];
		}),
	);

const scenarioReportOf = (params: RowParams): ScenarioReport[] | undefined =>
	params.build.evaluation.set.kind === SetKind.deepswe
		? params.build.scenarioList.map((scenario) => ({
				scenario: scenario.name,
				digest: scenario.digest,
				image: scenario.image,
				admission: scenario.admission,
				record: recordOf(params.build.evaluation, scenario.name),
				variant: scenarioVariantOf(scenario, params),
			}))
		: undefined;

export const buildReport = (params: BuildParams): Report => {
	const build = z.parse(z.custom<BuildParams>(), params);
	const side = sideOfRun({
		run: build.run,
		evaluation: build.evaluation,
		scenarioList: build.scenarioList,
	});
	const set = build.evaluation.set;
	const row = { build, side };
	return Report.parse(
		JSON.parse(
			JSON.stringify({
				version: 1,
				run: build.run,
				against: build.against?.run,
				set: {
					kind: set.kind,
					commit: set.kind === SetKind.deepswe ? set.commit : undefined,
					scenario: build.scenarioList.length,
					admitted: build.scenarioList.filter(
						(scenario) => scenario.admission === AdmissionResult.admitted,
					).length,
				},
				variant: side.variantList.map((variant) =>
					variantReportOf(variant, row),
				),
				ratio:
					build.anchor === undefined ? [] : ratioListOf(side, build.anchor),
				gain: gainListOf(side, build.against),
				agreement: agreementListOf(side, build.against),
				scenario: scenarioReportOf(row),
			}),
		),
	);
};
