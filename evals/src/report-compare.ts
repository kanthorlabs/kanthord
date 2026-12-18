import { z } from "zod";
import type {
	AgreementReport,
	CellCount,
	Edge,
	GainReport,
	GainWord,
	RatioReport,
	VariantSide,
} from "./report-contract.ts";
import {
	gainOf,
	gainRangeOf,
	type Range,
	ratioOf,
	ratioRangeOf,
	shareRangeOf,
	type TallyPair,
} from "./report-draw.ts";
import { type VariantName, variantKeyOf } from "./report-read.ts";
import {
	type SharedEntry,
	type SharedParams,
	type Side,
	type SideEntry,
	sharedEntryListOf,
} from "./report-side.ts";

export interface AnchorParams {
	side: Side;
	variant: VariantName;
}

export interface ShareReport {
	agreement: number;
	low: number;
	high: number;
}

const lowerEdge = 0.8;
const upperEdge = 1.2;
const roundDigitCount = 6;

export const roundOf = (value: number): number =>
	Number(value.toFixed(roundDigitCount));

const roundedOf = (value: number | undefined): number | undefined =>
	value === undefined ? undefined : roundOf(value);

const sideOf = (side: Side, variant: VariantName): VariantSide => ({
	arm: variant.arm,
	model: variant.model,
	run: side.run,
});

const pairListOf = (entryList: SharedEntry[]): TallyPair[] =>
	entryList.map((entry) => ({ before: entry.first, after: entry.second }));

const lowerEdgeOf = (range: Range): Edge => {
	if (range.low !== undefined && range.low >= lowerEdge) {
		return "inside";
	}
	return range.high !== undefined && range.high < lowerEdge
		? "outside"
		: "not_decided";
};

const upperEdgeOf = (range: Range): Edge => {
	if (range.high !== undefined && range.high <= upperEdge) {
		return "inside";
	}
	return range.low !== undefined && range.low > upperEdge
		? "outside"
		: "not_decided";
};

const isSameVariant = (left: VariantName, right: VariantName): boolean =>
	left.arm === right.arm && left.model === right.model;

const ratioRowOf = (
	variant: VariantName,
	params: RatioRowParams,
): RatioReport[] => {
	const pairList = pairListOf(
		sharedEntryListOf({
			first: params.anchor.side,
			firstVariant: params.anchor.variant,
			second: params.side,
			secondVariant: variant,
		}),
	);
	if (pairList.length === 0) {
		return [];
	}
	const ratio = ratioOf(pairList);
	const range: Range =
		ratio === undefined
			? { low: undefined, high: undefined }
			: ratioRangeOf(pairList);
	return [
		{
			variant: sideOf(params.side, variant),
			anchor: sideOf(params.anchor.side, params.anchor.variant),
			scenario: pairList.length,
			ratio: roundedOf(ratio),
			low: roundedOf(range.low),
			high: roundedOf(range.high),
			lower_edge: ratio === undefined ? "not_decided" : lowerEdgeOf(range),
			upper_edge: ratio === undefined ? "not_decided" : upperEdgeOf(range),
		},
	];
};

interface RatioRowParams {
	side: Side;
	anchor: AnchorParams;
}

export const ratioListOf = (
	side: Side,
	anchor: AnchorParams,
): RatioReport[] => {
	const params = z.parse(z.custom<RatioRowParams>(), { side, anchor });
	const isSameRun = params.anchor.side.run === params.side.run;
	return params.side.variantList
		.filter(
			(variant) =>
				!(isSameRun && isSameVariant(variant, params.anchor.variant)),
		)
		.flatMap((variant) => ratioRowOf(variant, params));
};

const gainWordOf = (range: Range): GainWord => {
	if ((range.low ?? 0) > 0) {
		return "better";
	}
	return (range.high ?? 0) < 0 ? "worse" : "not_decided";
};

const gainRowOf = (params: SharedParams): GainReport[] => {
	const pairList = pairListOf(sharedEntryListOf(params));
	if (pairList.length === 0) {
		return [];
	}
	const range = gainRangeOf(pairList);
	return [
		{
			before: sideOf(params.first, params.firstVariant),
			after: sideOf(params.second, params.secondVariant),
			scenario: pairList.length,
			gain: roundOf(gainOf(pairList)),
			low: roundOf(range.low ?? 0),
			high: roundOf(range.high ?? 0),
			word: gainWordOf(range),
		},
	];
};

const armPairListOf = (side: Side): SharedParams[] => {
	const modelList = [...new Set(side.variantList.map((item) => item.model))];
	return modelList.flatMap((model) => {
		const armList = side.variantList.filter((item) => item.model === model);
		return armList.flatMap((before, position) =>
			armList.slice(position + 1).map((after) => ({
				first: side,
				firstVariant: before,
				second: side,
				secondVariant: after,
			})),
		);
	});
};

export const gainListOf = (
	side: Side,
	against: Side | undefined,
): GainReport[] => {
	const input = z.parse(z.custom<Side>(), side);
	const acrossList: SharedParams[] =
		against === undefined
			? []
			: input.variantList.map((variant) => ({
					first: against,
					firstVariant: variant,
					second: input,
					secondVariant: variant,
				}));
	return [...armPairListOf(input), ...acrossList].flatMap(gainRowOf);
};

const cellListOf = (cell: CellCount): string[] =>
	Object.entries(cell).flatMap(([name, count]) => (count > 0 ? [name] : []));

const majorityOf = (cell: CellCount): string | undefined => {
	const total = Object.values(cell).reduce((sum, count) => sum + count, 0);
	return Object.entries(cell).find(([, count]) => count * 2 > total)?.[0];
};

const shareReportOf = (agreeList: boolean[]): ShareReport | undefined => {
	if (agreeList.length === 0) {
		return undefined;
	}
	const range = shareRangeOf(agreeList);
	return {
		agreement: roundOf(
			agreeList.filter((agree) => agree).length / agreeList.length,
		),
		low: roundOf(range.low ?? 0),
		high: roundOf(range.high ?? 0),
	};
};

const cellEntryListOf = (side: Side, variant: VariantName): SideEntry[] => [
	...(side.entryByVariant.get(variantKeyOf(variant)) ?? new Map()).values(),
];

export const variantAgreementOf = (
	side: Side,
	variant: VariantName,
): ShareReport | undefined =>
	shareReportOf(
		cellEntryListOf(z.parse(z.custom<Side>(), side), variant).flatMap(
			(entry) =>
				entry.cell === undefined ? [] : [cellListOf(entry.cell).length === 1],
		),
	);

const isMajorityShared = (entry: SharedEntry): boolean => {
	const first = entry.first.cell ? majorityOf(entry.first.cell) : undefined;
	const second = entry.second.cell ? majorityOf(entry.second.cell) : undefined;
	return first !== undefined && first === second;
};

const agreementRowOf = (params: SharedParams): AgreementReport[] => {
	const entryList = sharedEntryListOf(params).filter(
		(entry) =>
			entry.first.cell !== undefined && entry.second.cell !== undefined,
	);
	const share = shareReportOf(entryList.map(isMajorityShared));
	return share === undefined
		? []
		: [
				{
					first: sideOf(params.first, params.firstVariant),
					second: sideOf(params.second, params.secondVariant),
					scenario: entryList.length,
					...share,
				},
			];
};

const hasCell = (side: Side, variant: VariantName): boolean =>
	cellEntryListOf(side, variant).some((entry) => entry.cell !== undefined);

export const agreementListOf = (
	side: Side,
	against: Side | undefined,
): AgreementReport[] => {
	const input = z.parse(z.custom<Side>(), side);
	const cellList = input.variantList.filter((variant) =>
		hasCell(input, variant),
	);
	const insideList: SharedParams[] = cellList.flatMap((first, position) =>
		cellList.slice(position + 1).map((second) => ({
			first: input,
			firstVariant: first,
			second: input,
			secondVariant: second,
		})),
	);
	const againstList =
		against === undefined
			? []
			: against.variantList.filter((variant) => hasCell(against, variant));
	const acrossList: SharedParams[] = againstList.flatMap((first) =>
		cellList.map((second) => ({
			first: against as Side,
			firstVariant: first,
			second: input,
			secondVariant: second,
		})),
	);
	return [...insideList, ...acrossList].flatMap(agreementRowOf);
};
