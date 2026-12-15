import { z } from "zod";
import { digit, isEvery, letter, Text } from "../text.ts";
import {
	decimalPoint,
	keyBegin,
	keyFence,
	type Place,
	urlMark,
	whitespace,
} from "./secret-sign.ts";

interface Walk {
	line: string;
	lastEnd: number;
}

interface Cursor {
	begin: number;
	end: number;
}

interface OpenParams {
	open: string;
	at: number;
	from: number;
}

const fixturePrefixList = ["debug_", "test_"];
const localHostSet = new Set(["localhost", "127.0.0.1"]);
const privateHostPrefix = "192.168.";
const privateHostPartLimit = 3;
const dsnMarkList = ["@tcp(", "@unix("];
const dsnHostPrefixList = ["tcp(", "unix("];
const schemeCharacter = `${letter}${digit}+.-`;
const userExcluded = `/${whitespace}:@"'`;
const passwordExcluded = `/${whitespace}@"'$<`;
const keyEnd = `${keyFence}END `;
const keyLabel = "PRIVATE KEY";
const keyLabelCharacter = `ABCDEFGHIJKLMNOPQRSTUVWXYZ${digit} `;

// allow-regex: the user, the password and the host of kind 4 of `scan.sh` line 35, read from a fixed place after `://` (R46)
const urlTail =
	/[^/ \t\n\v\f\r:@"']+:(?<password>[^/ \t\n\v\f\r@"'$<]+)@[^/ \t\n\v\f\r:?#"'),]+/dy;

// allow-regex: the host of kind 5 of `scan.sh` line 36, read from a fixed place at `@tcp(` or `@unix(` (R46)
const dsnTail = /@(?:tcp|unix)\([^): \t\n\v\f\r]+/y;

export const isFixture = (value: string): boolean => {
	const text = z.parse(Text, value);
	return fixturePrefixList.some((prefix) => text.startsWith(prefix));
};

const isPrivateHost = (host: string): boolean => {
	const partList = host.slice(privateHostPrefix.length).split(decimalPoint);
	return (
		host.startsWith(privateHostPrefix) &&
		partList.length === 2 &&
		partList.every(
			(part) =>
				part !== "" &&
				part.length <= privateHostPartLimit &&
				isEvery(part, digit),
		)
	);
};

const hostOf = (text: string): string => {
	const host = text.slice(text.lastIndexOf("@") + 1);
	const prefix = dsnHostPrefixList.find((item) => host.startsWith(item)) ?? "";
	return host.slice(prefix.length);
};

const isDsnKept = (text: string, password: string): boolean => {
	const host = hostOf(text);
	return !(
		localHostSet.has(host) ||
		isPrivateHost(host) ||
		isFixture(password)
	);
};

export const isLetter = (character: string): boolean =>
	z.parse(Text, character) !== "" && letter.includes(character);

const isIn = (character: string, set: string): boolean =>
	character !== "" && set.includes(character);

const schemeStartOf = (walk: Walk, at: number): number => {
	let start = at;
	while (
		start > walk.lastEnd &&
		isIn(walk.line.charAt(start - 1), schemeCharacter)
	) {
		start -= 1;
	}
	while (start < at && !isLetter(walk.line.charAt(start))) {
		start += 1;
	}
	return start;
};

const passwordPlaceOf = (tail: RegExpExecArray): Place => {
	const [start, end] = tail.indices?.groups?.password ?? [0, 0];
	return { start, end };
};

export const urlPlaceListOf = (line: string): Place[] => {
	z.parse(Text, line);
	const walk: Walk = { line, lastEnd: 0 };
	const placeList: Place[] = [];
	let at = line.indexOf(urlMark);
	while (at !== -1) {
		const start = schemeStartOf(walk, at);
		urlTail.lastIndex = at + urlMark.length;
		const tail = start < at ? urlTail.exec(line) : null;
		const end = at + urlMark.length + (tail?.[0].length ?? 0);
		if (
			tail !== null &&
			isDsnKept(line.slice(start, end), tail.groups?.password ?? "")
		) {
			placeList.push(passwordPlaceOf(tail));
		}
		if (tail !== null) {
			walk.lastEnd = end;
		}
		at = line.indexOf(urlMark, Math.max(at + 1, walk.lastEnd));
	}
	return placeList;
};

const dsnAnchorOf = (line: string, from: number): number => {
	let at = line.indexOf("@", from);
	while (at !== -1 && !dsnMarkList.some((mark) => line.startsWith(mark, at))) {
		at = line.indexOf("@", at + 1);
	}
	return at;
};

const passwordStartOf = (walk: Walk, at: number): number => {
	let start = at;
	while (
		start > walk.lastEnd &&
		!isIn(walk.line.charAt(start - 1), passwordExcluded)
	) {
		start -= 1;
	}
	return start;
};

const userStartOf = (walk: Walk, colon: number): number => {
	let start = colon;
	while (
		start > walk.lastEnd &&
		!isIn(walk.line.charAt(start - 1), userExcluded)
	) {
		start -= 1;
	}
	return start;
};

const dsnColonOf = (walk: Walk, at: number): number => {
	for (let colon = passwordStartOf(walk, at); colon <= at - 2; colon += 1) {
		if (walk.line.charAt(colon) === ":" && userStartOf(walk, colon) < colon) {
			return colon;
		}
	}
	return -1;
};

export const dsnPlaceListOf = (line: string): Place[] => {
	z.parse(Text, line);
	const walk: Walk = { line, lastEnd: 0 };
	const placeList: Place[] = [];
	let at = dsnAnchorOf(line, 0);
	while (at !== -1) {
		const colon = dsnColonOf(walk, at);
		dsnTail.lastIndex = at;
		const tail = colon === -1 ? null : dsnTail.exec(line);
		const start = userStartOf(walk, colon);
		const end = at + (tail?.[0].length ?? 0);
		if (
			tail !== null &&
			isDsnKept(line.slice(start, end), line.slice(colon + 1, at))
		) {
			placeList.push({ start: colon + 1, end: at });
		}
		if (tail !== null) {
			walk.lastEnd = end;
		}
		at = dsnAnchorOf(line, Math.max(at + 1, walk.lastEnd));
	}
	return placeList;
};

const nextOpenOf = (part: string, params: OpenParams): number =>
	params.at !== -1 && params.at < params.from
		? part.indexOf(params.open, params.from)
		: params.at;

const labelEndOf = (part: string, from: number): number => {
	let end = from;
	while (end < part.length && keyLabelCharacter.includes(part.charAt(end))) {
		end += 1;
	}
	return end;
};

export const markerPlaceListOf = (part: string): Place[] => {
	z.parse(Text, part);
	const placeList: Place[] = [];
	const cursor: Cursor = {
		begin: part.indexOf(keyBegin),
		end: part.indexOf(keyEnd),
	};
	let from = 0;
	while (cursor.begin !== -1 || cursor.end !== -1) {
		const isBegin =
			cursor.begin !== -1 && (cursor.end === -1 || cursor.begin < cursor.end);
		const start = isBegin ? cursor.begin : cursor.end;
		const labelStart = start + (isBegin ? keyBegin : keyEnd).length;
		const labelEnd = labelEndOf(part, labelStart);
		const isMarker =
			part.startsWith(keyFence, labelEnd) &&
			part.slice(labelStart, labelEnd).includes(keyLabel);
		if (isMarker) {
			placeList.push({ start, end: labelEnd + keyFence.length });
		}
		from = isMarker ? labelEnd + keyFence.length : start + 1;
		cursor.begin = nextOpenOf(part, { open: keyBegin, at: cursor.begin, from });
		cursor.end = nextOpenOf(part, { open: keyEnd, at: cursor.end, from });
	}
	return placeList;
};
