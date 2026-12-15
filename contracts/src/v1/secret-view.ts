import { z } from "zod";
import { isEvery, Text } from "../text.ts";
import { hexDigit, lineFeed, type Place, quote } from "./secret-sign.ts";

interface Literal {
	open: number;
	close: number;
}

interface Close {
	at: number;
	hasEscape: boolean;
}

interface Escape {
	character: string;
	size: number;
}

interface Run {
	viewStart: number;
	viewEnd: number;
	originStart: number;
	originEnd: number;
}

interface Decoded {
	text: string;
	runList: Run[];
}

export interface View extends Decoded {
	viewStartList: number[];
}

interface Builder {
	partList: string[];
	runList: Run[];
	viewAt: number;
}

interface CopyParams extends Place {
	text: string;
}

interface DecodedParams {
	decoded: Decoded;
	originStart: number;
}

const backslash = "\\";
const depthLimit = 6;

const simpleEscape = new Map([
	['"', '"'],
	["\\", "\\"],
	["/", "/"],
	["b", "\b"],
	["f", "\f"],
	["n", "\n"],
	["r", "\r"],
	["t", "\t"],
]);

const closeOf = (text: string, open: number): Close => {
	let at = open + 1;
	let hasEscape = false;
	while (at < text.length && text[at] !== quote && text[at] !== lineFeed) {
		const isEscape = text[at] === backslash && text[at + 1] !== lineFeed;
		hasEscape ||= isEscape;
		at += isEscape ? 2 : 1;
	}
	return { at, hasEscape };
};

const literalListOf = (text: string): Literal[] => {
	const literalList: Literal[] = [];
	let open = text.indexOf(quote);
	while (open !== -1) {
		const close = closeOf(text, open);
		const isClosed = close.at < text.length && text[close.at] === quote;
		if (isClosed && close.hasEscape) {
			literalList.push({ open, close: close.at });
		}
		const next = close.at + Number(isClosed);
		open = close.at >= text.length ? -1 : text.indexOf(quote, next);
	}
	return literalList;
};

const escapeAt = (content: string, slash: number): Escape => {
	const next = content.charAt(slash + 1);
	const hex = content.slice(slash + 2, slash + 6);
	if (next === "u" && hex.length === 4 && isEvery(hex, hexDigit)) {
		return {
			character: String.fromCharCode(Number.parseInt(hex, 16)),
			size: 6,
		};
	}
	const simple = simpleEscape.get(next);
	return simple === undefined
		? { character: backslash, size: 1 }
		: { character: simple, size: 2 };
};

const isCopy = (run: Run): boolean =>
	run.viewEnd - run.viewStart === run.originEnd - run.originStart;

const pushCopy = (builder: Builder, params: CopyParams): void => {
	if (params.end <= params.start) {
		return;
	}
	const size = params.end - params.start;
	builder.partList.push(params.text.slice(params.start, params.end));
	builder.runList.push({
		viewStart: builder.viewAt,
		viewEnd: builder.viewAt + size,
		originStart: params.start,
		originEnd: params.end,
	});
	builder.viewAt += size;
};

const pushDecoded = (builder: Builder, params: DecodedParams): void => {
	builder.partList.push(params.decoded.text);
	for (const run of params.decoded.runList) {
		builder.runList.push({
			viewStart: builder.viewAt + run.viewStart,
			viewEnd: builder.viewAt + run.viewEnd,
			originStart: params.originStart + run.originStart,
			originEnd: params.originStart + run.originEnd,
		});
	}
	builder.viewAt += params.decoded.text.length;
};

const newBuilder = (): Builder => ({ partList: [], runList: [], viewAt: 0 });

const decodedOf = (builder: Builder): Decoded => ({
	text: builder.partList.join(""),
	runList: builder.runList,
});

const decode = (content: string): Decoded => {
	const builder = newBuilder();
	let at = 0;
	let slash = content.indexOf(backslash);
	while (slash !== -1) {
		const step = escapeAt(content, slash);
		pushCopy(builder, { text: content, start: at, end: slash });
		pushDecoded(builder, {
			decoded: {
				text: step.character,
				runList: [
					{ viewStart: 0, viewEnd: 1, originStart: 0, originEnd: step.size },
				],
			},
			originStart: slash,
		});
		at = slash + step.size;
		slash = content.indexOf(backslash, at);
	}
	pushCopy(builder, { text: content, start: at, end: content.length });
	return decodedOf(builder);
};

const startListOf = (runList: Run[]): number[] =>
	runList.map((run) => run.viewStart);

const isObject = (value: unknown): value is object =>
	typeof value === "object" && value !== null;

const NumberList = z.custom<number[]>(Array.isArray);

const Position = z.number();

const ViewShape = z.custom<View>(
	(value) =>
		isObject(value) &&
		typeof Reflect.get(value, "text") === "string" &&
		Array.isArray(Reflect.get(value, "runList")) &&
		Array.isArray(Reflect.get(value, "viewStartList")),
);

export const lastAtOrBefore = (sortedList: number[], value: number): number => {
	z.parse(NumberList, sortedList);
	z.parse(Position, value);
	let low = 0;
	let high = sortedList.length;
	while (low < high) {
		const middle = Math.floor((low + high) / 2);
		const isBefore = (sortedList[middle] ?? 0) <= value;
		low = isBefore ? middle + 1 : low;
		high = isBefore ? high : middle;
	}
	return low - 1;
};

export const spanAt = (view: View, position: number): Place => {
	z.parse(ViewShape, view);
	z.parse(Position, position);
	const run = view.runList[lastAtOrBefore(view.viewStartList, position)];
	if (run === undefined) {
		return { start: position, end: position + 1 };
	}
	if (!isCopy(run)) {
		return { start: run.originStart, end: run.originEnd };
	}
	const at = run.originStart + position - run.viewStart;
	return { start: at, end: at + 1 };
};

const splitCopy = (inner: Run, outer: View): Run[] => {
	const runList: Run[] = [];
	let index = Math.max(
		lastAtOrBefore(outer.viewStartList, inner.originStart),
		0,
	);
	let run = outer.runList[index];
	while (run !== undefined && run.viewStart < inner.originEnd) {
		const from = Math.max(inner.originStart, run.viewStart);
		const to = Math.min(inner.originEnd, run.viewEnd);
		const viewStart = inner.viewStart + from - inner.originStart;
		const originStart = isCopy(run)
			? run.originStart + from - run.viewStart
			: run.originStart;
		const originEnd = isCopy(run)
			? run.originStart + to - run.viewStart
			: run.originEnd;
		if (to > from) {
			runList.push({
				viewStart,
				viewEnd: viewStart + to - from,
				originStart,
				originEnd,
			});
		}
		index += 1;
		run = outer.runList[index];
	}
	return runList;
};

const composedOf = (inner: Run, outer: View): Run[] =>
	isCopy(inner)
		? splitCopy(inner, outer)
		: [
				{
					viewStart: inner.viewStart,
					viewEnd: inner.viewEnd,
					originStart: spanAt(outer, inner.originStart).start,
					originEnd: spanAt(outer, inner.originEnd - 1).end,
				},
			];

const compose = (inner: Decoded, outer: Decoded): Decoded => {
	const outerView = { ...outer, viewStartList: startListOf(outer.runList) };
	return {
		text: inner.text,
		runList: inner.runList.flatMap((run) => composedOf(run, outerView)),
	};
};

const deepDecode = (content: string, depth: number): Decoded => {
	const decoded = decode(content);
	return depth >= depthLimit
		? decoded
		: compose(literalDecoded(decoded.text, depth + 1), decoded);
};

const literalDecoded = (text: string, depth: number): Decoded => {
	const builder = newBuilder();
	let at = 0;
	for (const literal of literalListOf(text)) {
		pushCopy(builder, { text, start: at, end: literal.open + 1 });
		pushDecoded(builder, {
			decoded: deepDecode(text.slice(literal.open + 1, literal.close), depth),
			originStart: literal.open + 1,
		});
		at = literal.close;
	}
	pushCopy(builder, { text, start: at, end: text.length });
	return decodedOf(builder);
};

export const viewOf = (text: string): View => {
	const decoded = literalDecoded(z.parse(Text, text), 1);
	return { ...decoded, viewStartList: startListOf(decoded.runList) };
};

export const originStartOf = (view: View, position: number): number => {
	z.parse(ViewShape, view);
	z.parse(Position, position);
	return position >= view.text.length
		? (view.runList.at(-1)?.originEnd ?? 0)
		: spanAt(view, position).start;
};
