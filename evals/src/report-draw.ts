import { z } from "zod";

export interface Tally {
	passed: number;
	counted: number;
}

export interface TallyPair {
	before: Tally;
	after: Tally;
}

export interface Range {
	low: number | undefined;
	high: number | undefined;
}

interface Generator {
	state: number;
}

export const DRAW_COUNT = 10_000;
const drawSeed = 0x4b_41_4e_54;
const lowPosition = Math.floor(DRAW_COUNT * 0.025);
const highPosition = Math.ceil(DRAW_COUNT * 0.975) - 1;
const wordSize = 2 ** 32;

const nextOf = (generator: Generator): number => {
	generator.state = (generator.state + 0x6d_2b_79_f5) | 0;
	let value = generator.state;
	value = Math.imul(value ^ (value >>> 15), value | 1);
	value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
	return ((value ^ (value >>> 14)) >>> 0) / wordSize;
};

const drawnPositionListOf = (generator: Generator, size: number): number[] =>
	Array.from({ length: size }, () => Math.floor(nextOf(generator) * size));

const sumOf = (tallyList: Tally[]): Tally =>
	tallyList.reduce(
		(total, tally) => ({
			passed: total.passed + tally.passed,
			counted: total.counted + tally.counted,
		}),
		{ passed: 0, counted: 0 },
	);

export const rateOf = (tally: Tally): number | undefined =>
	tally.counted === 0 ? undefined : tally.passed / tally.counted;

const rangeOfValue = (valueList: number[]): Range => {
	const sorted = [...valueList].sort((left, right) => left - right);
	const high = sorted[highPosition] ?? Number.POSITIVE_INFINITY;
	return {
		low: sorted[lowPosition],
		high: Number.isFinite(high) ? high : undefined,
	};
};

const drawnListOf = <Item>(itemList: Item[]): Item[][] => {
	const generator: Generator = { state: drawSeed };
	return Array.from({ length: DRAW_COUNT }, () =>
		drawnPositionListOf(generator, itemList.length).map(
			(position) => itemList[position] as Item,
		),
	);
};

const drawnRateOf = (drawn: Tally[]): number => rateOf(sumOf(drawn)) ?? 0;

const drawnShareOf = (drawn: boolean[]): number =>
	drawn.filter((agree) => agree).length / drawn.length;

const pairRateOf = (pairList: TallyPair[]) => ({
	before: rateOf(sumOf(pairList.map((pair) => pair.before))) ?? 0,
	after: rateOf(sumOf(pairList.map((pair) => pair.after))) ?? 0,
});

const ratioValueOf = (pairList: TallyPair[]): number => {
	const rate = pairRateOf(pairList);
	return rate.before === 0
		? Number.POSITIVE_INFINITY
		: rate.after / rate.before;
};

const gainValueOf = (pairList: TallyPair[]): number => {
	const rate = pairRateOf(pairList);
	return rate.after - rate.before;
};

export const rateRangeOf = (tallyList: Tally[]): Range =>
	rangeOfValue(
		drawnListOf(z.parse(z.custom<Tally[]>(), tallyList)).map(drawnRateOf),
	);

export const ratioRangeOf = (pairList: TallyPair[]): Range =>
	rangeOfValue(
		drawnListOf(z.parse(z.custom<TallyPair[]>(), pairList)).map(ratioValueOf),
	);

export const gainRangeOf = (pairList: TallyPair[]): Range =>
	rangeOfValue(
		drawnListOf(z.parse(z.custom<TallyPair[]>(), pairList)).map(gainValueOf),
	);

export const shareRangeOf = (agreeList: boolean[]): Range =>
	rangeOfValue(
		drawnListOf(z.parse(z.array(z.boolean()), agreeList)).map(drawnShareOf),
	);

export const ratioOf = (pairList: TallyPair[]): number | undefined => {
	const rate = pairRateOf(z.parse(z.custom<TallyPair[]>(), pairList));
	return rate.before === 0 ? undefined : rate.after / rate.before;
};

export const gainOf = (pairList: TallyPair[]): number =>
	gainValueOf(z.parse(z.custom<TallyPair[]>(), pairList));
