import { z } from "zod";
import { digit, isEvery, letter, Text } from "../text.ts";
import type { Found } from "./secret-detector.ts";
import { SecretKind } from "./secret-kind.ts";
import { isLetter } from "./secret-place.ts";
import {
	keyBegin,
	lineFeed,
	nameCharacter,
	type Place,
	whitespace,
} from "./secret-sign.ts";
import { lastAtOrBefore } from "./secret-view.ts";

interface RunParams {
	at: number;
	set: string;
}

interface StepParams {
	at: number;
	token: Token;
}

interface KeyText {
	text: string;
	lineList: Line[];
	lineStartList: number[];
}

interface MarkerParams {
	marker: Marker;
	limit: number;
}

interface Marker extends Place {
	isBegin: boolean;
	lineIndex: number;
}

interface Line extends Place {
	text: string;
}

interface Form {
	prefixList: Token[];
	suffixList: Token[];
	size: number;
}

type TokenType = "word" | "space" | "sign" | "literal";

interface Token {
	type: TokenType;
	character: string;
}

type Payload = "body" | "header";

interface FormParams {
	form: Form;
	payload: Payload;
}

interface WalkParams extends FormParams {
	lineList: Line[];
	from: number;
	step: number;
	bound: number;
	isTargetNamed: boolean;
}

interface Pairing {
	open: number;
	covered: number;
}

const base64Character = `${letter}${digit}+/=`;
const strongRun = 40;
const markerRun = 24;
const formLineLimit = 512;
const gapLimit = 3;
const diffSignList = [" ", "+", "-"];
const formSignList = [":", "-"];
const headerSeparator = ": ";
const headerNameCharacter = `${letter}${digit}-`;

const lineListOf = (text: string): Line[] => {
	const lineList: Line[] = [];
	let start = 0;
	for (const line of text.split(lineFeed)) {
		lineList.push({ start, end: start + line.length, text: line });
		start += line.length + 1;
	}
	return lineList;
};

const hasRun = (text: string, size: number): boolean => {
	let run = 0;
	for (const character of text) {
		run = base64Character.includes(character) ? run + 1 : 0;
		if (run >= size) {
			return true;
		}
	}
	return false;
};

const isStrong = (line: Line | undefined): boolean =>
	line !== undefined && hasRun(line.text, strongRun);

const tokenTypeOf = (character: string): TokenType => {
	if (nameCharacter.includes(character)) {
		return "word";
	}
	if (whitespace.includes(character)) {
		return "space";
	}
	return formSignList.includes(character) ? "sign" : "literal";
};

const tokenListOf = (text: string): Token[] => {
	const tokenList: Token[] = [];
	for (const character of text) {
		const type = tokenTypeOf(character);
		const last = tokenList.at(-1);
		const isRun = (type === "word" || type === "space") && last?.type === type;
		if (!isRun) {
			tokenList.push({ type, character });
		}
	}
	return tokenList;
};

const formOf = (line: Line, marker: Marker): Form => {
	const prefix = line.text.slice(0, marker.start - line.start);
	const bare = diffSignList.includes(prefix.charAt(0))
		? prefix.slice(1)
		: prefix;
	const prefixList = tokenListOf(bare);
	const suffixList = tokenListOf(line.text.slice(marker.end - line.start));
	return {
		prefixList,
		suffixList,
		size: [...prefixList, ...suffixList].filter(
			(token) => token.type !== "space",
		).length,
	};
};

const runEndOf = (text: string, params: RunParams): number => {
	let at = params.at;
	while (at < text.length && params.set.includes(text.charAt(at))) {
		at += 1;
	}
	return at;
};

const runStartOf = (text: string, params: RunParams): number => {
	let at = params.at;
	while (at > 0 && params.set.includes(text.charAt(at - 1))) {
		at -= 1;
	}
	return at;
};

const isSameSign = (character: string, token: Token): boolean =>
	token.type === "sign"
		? formSignList.includes(character)
		: character === token.character;

const forwardOf = (text: string, params: StepParams): number => {
	const { at, token } = params;
	if (at < 0) {
		return -1;
	}
	if (token.type === "space") {
		return runEndOf(text, { at, set: whitespace });
	}
	if (token.type === "word") {
		const end = runEndOf(text, { at, set: nameCharacter });
		return end > at ? end : -1;
	}
	return at < text.length && isSameSign(text.charAt(at), token) ? at + 1 : -1;
};

const backwardOf = (text: string, params: StepParams): number => {
	const { at, token } = params;
	if (at < 0) {
		return -1;
	}
	if (token.type === "space") {
		return runStartOf(text, { at, set: whitespace });
	}
	if (token.type === "word") {
		const start = runStartOf(text, { at, set: nameCharacter });
		return start < at ? start : -1;
	}
	return at > 0 && isSameSign(text.charAt(at - 1), token) ? at - 1 : -1;
};

const isHeaderText = (text: string): boolean => {
	const nameEnd = runEndOf(text, { at: 1, set: headerNameCharacter });
	return (
		text === "" ||
		(isLetter(text.charAt(0)) && text.startsWith(headerSeparator, nameEnd))
	);
};

const isPayload = (text: string, payload: Payload): boolean =>
	payload === "header"
		? isHeaderText(text)
		: text !== "" && isEvery(text, base64Character);

const middleOf = (text: string, form: Form): string | undefined => {
	if (text.length < form.size) {
		return undefined;
	}
	const head = form.prefixList.reduce(
		(at, token) => forwardOf(text, { at, token }),
		runEndOf(text, { at: 0, set: whitespace }),
	);
	const tail = form.suffixList.reduceRight(
		(at, token) => backwardOf(text, { at, token }),
		runStartOf(text, { at: text.length, set: whitespace }),
	);
	return head === -1 || tail === -1 || head > tail
		? undefined
		: text.slice(head, tail);
};

const isFormLine = (text: string, params: FormParams): boolean => {
	const bare = diffSignList.includes(text.charAt(0)) ? text.slice(1) : text;
	return [text, bare].some((candidate) => {
		const middle = middleOf(candidate, params.form);
		return middle !== undefined && isPayload(middle, params.payload);
	});
};

const isTaken = (line: Line, params: FormParams): boolean =>
	(params.payload === "body" && isStrong(line)) ||
	(line.text.length <= formLineLimit && isFormLine(line.text, params));

const isInside = (index: number, params: WalkParams): boolean =>
	params.step > 0 ? index < params.bound : index > params.bound;

const isTarget = (line: Line | undefined, params: WalkParams): boolean =>
	line !== undefined &&
	(isStrong(line) ||
		(isTaken(line, params) &&
			(!params.isTargetNamed || line.text.includes(headerSeparator))));

const jumpOf = (index: number, params: WalkParams): number =>
	Array.from({ length: gapLimit }, (_, position) => position + 1).find(
		(offset) =>
			isInside(index + params.step * offset, params) &&
			isTarget(params.lineList[index + params.step * offset], params),
	) ?? 0;

const walkOf = (params: WalkParams): number => {
	let index = params.from;
	let last = params.from - params.step;
	while (isInside(index, params)) {
		const line = params.lineList[index];
		const isLineTaken = line !== undefined && isTaken(line, params);
		last = isLineTaken ? index : last;
		const jump = isLineTaken ? 1 : jumpOf(index, params);
		if (jump === 0) {
			return last;
		}
		index += params.step * jump;
	}
	return last;
};

const lineAt = (keyText: KeyText, index: number): Line =>
	keyText.lineList[index] ?? { start: 0, end: 0, text: "" };

const beginPlaceOf = (keyText: KeyText, params: MarkerParams): Place => {
	const { marker, limit } = params;
	const line = lineAt(keyText, marker.lineIndex);
	const tail = keyText.text.slice(marker.end, Math.min(line.end, limit));
	const lineEnd = hasRun(tail, markerRun)
		? Math.min(line.end, limit)
		: marker.end;
	const bound = lastAtOrBefore(keyText.lineStartList, limit - 1) + 1;
	const first = marker.lineIndex + 1;
	if (first >= bound) {
		return { start: marker.start, end: lineEnd };
	}
	const form = formOf(line, marker);
	const lastHeader = walkOf({
		lineList: keyText.lineList,
		form,
		payload: "header",
		from: first,
		step: 1,
		bound,
		isTargetNamed: true,
	});
	const bodyStart = Math.max(first, lastHeader + 1);
	const lastBody = Math.max(
		walkOf({
			lineList: keyText.lineList,
			form,
			payload: "body",
			from: bodyStart,
			step: 1,
			bound,
			isTargetNamed: false,
		}),
		lastHeader,
	);
	return {
		start: marker.start,
		end:
			lastBody >= bodyStart
				? Math.min(lineAt(keyText, lastBody).end, limit)
				: lineEnd,
	};
};

const firstLineAfter = (keyText: KeyText, position: number): number => {
	const index = Math.max(lastAtOrBefore(keyText.lineStartList, position), 0);
	return lineAt(keyText, index).end > position ? index : index + 1;
};

const endPlaceOf = (keyText: KeyText, params: MarkerParams): Place => {
	const { marker, limit } = params;
	const line = lineAt(keyText, marker.lineIndex);
	const head = keyText.text.slice(Math.max(line.start, limit), marker.start);
	const lineStart = hasRun(head, markerRun)
		? Math.max(line.start, limit)
		: marker.start;
	const bound = firstLineAfter(keyText, limit) - 1;
	if (marker.lineIndex - 1 <= bound) {
		return { start: lineStart, end: marker.end };
	}
	const firstBody = walkOf({
		lineList: keyText.lineList,
		form: formOf(line, marker),
		payload: "body",
		from: marker.lineIndex - 1,
		step: -1,
		bound,
		isTargetNamed: false,
	});
	return {
		start:
			firstBody <= marker.lineIndex - 1
				? Math.max(lineAt(keyText, firstBody).start, limit)
				: lineStart,
		end: marker.end,
	};
};

const keyTextOf = (text: string): KeyText => {
	const lineList = lineListOf(text);
	return {
		text,
		lineList,
		lineStartList: lineList.map((line) => line.start),
	};
};

const markerOf = (found: Found, keyText: KeyText): Marker => ({
	start: found.start,
	end: found.end,
	isBegin: keyText.text.startsWith(keyBegin, found.start),
	lineIndex: lastAtOrBefore(keyText.lineStartList, found.start),
});

const keyPlaceListOf = (text: string, foundList: Found[]): Place[] => {
	const keyText = keyTextOf(text);
	const markerList = foundList.map((found) => markerOf(found, keyText));
	const placeList: Place[] = [...markerList];
	const pairing: Pairing = { open: -1, covered: 0 };
	for (const [position, marker] of markerList.entries()) {
		const open = markerList[pairing.open];
		if (marker.isBegin && open !== undefined) {
			placeList[pairing.open] = beginPlaceOf(keyText, {
				marker: open,
				limit: marker.start,
			});
		}
		if (marker.isBegin) {
			pairing.open = position;
			continue;
		}
		if (open !== undefined) {
			placeList[pairing.open] = { start: open.start, end: marker.end };
		}
		placeList[position] =
			open === undefined
				? endPlaceOf(keyText, { marker, limit: pairing.covered })
				: { start: open.start, end: marker.end };
		pairing.open = -1;
		pairing.covered = marker.end;
	}
	const last = markerList[pairing.open];
	if (last !== undefined) {
		placeList[pairing.open] = beginPlaceOf(keyText, {
			marker: last,
			limit: text.length,
		});
	}
	return placeList;
};

const FoundList = z.custom<Found[]>(Array.isArray);

export const withKeyPlace = (text: string, foundList: Found[]): Found[] => {
	z.parse(Text, text);
	z.parse(FoundList, foundList);
	const keyList = foundList
		.filter((found) => found.kind === SecretKind.privateKey)
		.toSorted((left, right) => left.start - right.start);
	if (keyList.length === 0) {
		return foundList;
	}
	const placeList = keyPlaceListOf(text, keyList);
	const keyPlace = new Map(
		keyList.map((found, position) => [found, placeList[position] ?? found]),
	);
	return foundList.map((found) => ({ ...found, ...keyPlace.get(found) }));
};
