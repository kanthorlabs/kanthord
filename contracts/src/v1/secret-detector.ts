import { z } from "zod";
import { digit, isEvery, letter, Text } from "../text.ts";
import { kindOrder, redactedPrefix, SecretKind } from "./secret-kind.ts";
import {
	dsnPlaceListOf,
	isFixture,
	markerPlaceListOf,
	urlPlaceListOf,
} from "./secret-place.ts";
import {
	decimalPoint,
	hexDigit,
	lineFeed,
	nameCharacter,
	type Place,
	quote,
	urlMark,
	whitespace,
} from "./secret-sign.ts";

interface Pattern {
	regex: RegExp;
	isKept: (match: RegExpExecArray) => boolean;
	placeOf: (match: RegExpExecArray) => Place;
}

interface Detector {
	kind: SecretKind;
	isExtended: boolean;
	placeListOf: (part: string) => Place[];
}

export interface Found {
	kind: SecretKind;
	order: number;
	start: number;
	end: number;
	lineStart: number;
}

interface PartParams {
	offset: number;
	lineStart: number;
}

interface ExtendParams {
	detector: Detector;
	place: Place;
}

const nul = "\0";
const singleQuote = "'";
const valueStopSign = `${whitespace}"'\`,;`;
const shortestMatch = 9;
const secretAccessKeySize = 40;
const maskSign = "<";
const unitLimit = 3;
const codeSignList = ["(", "[", "{", "$", "<", ",", ";"];
const namePathSeparatorList = ["::", "->"];
const pathPrefixList = ["/", "./", "../", "~/"];
const hexPrefixList = ["0x", "0X"];
const exponentSignList = ["e", "E"];
const numberSignList = ["+", "-"];
const numberPart = `${digit}_`;

// allow-regex: the value of the first fixture variable of a line, which `scan.sh` line 11 masks, after a separator of R43 or a byte order mark of R76
const fixtureVariable =
	/(?<=^|[ \t\n\v\f\r:|>+\-"'`\uFEFF])(?:E2E_|TEST_|DEBUG_)[A-Za-z0-9_]*(?:=|:[ \t\n\v\f\r]+)(?<value>"[^"]*"|'[^']*'|[^ \t\n\v\f\r]*)/d;

// allow-regex: kind 1 of `scan.sh` line 32
const accessKeyIdPattern = /\b(?:AKIA|ASIA|ABIA|ACCA)[A-Z0-9]{16}\b/g;

// allow-regex: kind 2 of `scan.sh` line 33, with its value as a group
const secretAccessKeyPattern =
	/aws_?secret_?(?:access_?)?key["']?[ \t\n\v\f\r]*[:=][ \t\n\v\f\r]*["']?(?<value>[A-Za-z0-9/+=]{40})/dgi;

// allow-regex: kind 3 of `scan.sh` line 34, with its value as a group
const sessionTokenPattern =
	/aws_?session_?token["']?[ \t\n\v\f\r]*[:=][ \t\n\v\f\r]*["']?(?<value>[A-Za-z0-9/+=]{100,})/dgi;

// allow-regex: kind 7 of `scan.sh` line 38
const githubTokenPattern =
	/\b(?:gh[pousr]_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{60,})\b/g;

// allow-regex: kind 8 of `scan.sh` line 39
const slackTokenPattern = /\bxox[abprs]-[A-Za-z0-9-]{10,}/g;

// allow-regex: kind 9 of `scan.sh` line 40
const stripeLiveKeyPattern = /\b(?:sk|rk)_live_[A-Za-z0-9]{24,}/g;

// allow-regex: kind 10 of `scan.sh` line 41
const googleApiKeyPattern = /\bAIza[A-Za-z0-9_-]{35}/g;

// allow-regex: kind 11 of `scan.sh` line 42
const anthropicOrOpenaiApiKeyPattern =
	/\bsk-(?:ant-|proj-)?[A-Za-z0-9_-]{32,}/g;

// allow-regex: kind 12 of `scan.sh` line 43
const passwordLiteralPattern =
	/(?:password|passwd|secret|api_?key|access_?token|auth_?token)["']?[ \t\n\v\f\r]*[:=][ \t\n\v\f\r]*["'](?<value>[^"' \t\n\v\f\r$<{][^"' \t\n\v\f\r]{7,})["']/dgi;

// allow-regex: kind 13 of `scan.sh` line 44, after a separator of R43 or a byte order mark of R76
const envFileSecretPattern =
	/(?<=^|[ \t\n\v\f\r:|>+\-"'`\uFEFF])[A-Z0-9_]*(?:PASSWORD|PASSWD|SECRET|TOKEN|API_KEY|PRIVATE_KEY)=["']?(?<value>[^ \t\n\v\f\r$"'{<]{8,})/dg;

// allow-regex: the second form of kind 13, `NAME : value` and `NAME = value` of R43, after a byte order mark of R76 too
const spacedEnvFileSecretPattern =
	/(?<=^|[ \t\n\v\f\r:|>+\-"'`\uFEFF])[A-Z0-9_]*(?:PASSWORD|PASSWD|SECRET|TOKEN|API_KEY|PRIVATE_KEY)(?:[ \t\n\v\f\r]*:[ \t\n\v\f\r]+|[ \t\n\v\f\r]+=[ \t\n\v\f\r]*|=[ \t\n\v\f\r]+)(?<quote>["']?)(?<value>[^ \t\n\v\f\r"'$<{][^ \t\n\v\f\r"']{7,})\k<quote>[ \t\n\v\f\r]*(?:(?:#|\/\/).*)?$/dgs;

const valueOfMatch = (match: RegExpExecArray): string =>
	match.groups?.value ?? "";

const isAny = (): boolean => true;

const isFixtureDropped = (match: RegExpExecArray): boolean =>
	!isFixture(valueOfMatch(match));

const wholePlaceOf = (match: RegExpExecArray): Place => ({
	start: match.index,
	end: match.index + match[0].length,
});

const valuePlaceOf = (match: RegExpExecArray): Place => {
	const [start, end] = match.indices?.groups?.value ?? [
		match.index,
		match.index + match[0].length,
	];
	return { start, end };
};

const secretAccessKeyPlaceOf = (match: RegExpExecArray): Place => ({
	start: match.index + match[0].length - secretAccessKeySize,
	end: match.index + match[0].length,
});

const isWord = (value: string): boolean => isEvery(value, `${letter}_`);

const isName = (part: string): boolean =>
	part !== "" &&
	!digit.includes(part.charAt(0)) &&
	isEvery(part, nameCharacter);

const isNamePath = (value: string): boolean => {
	const bare = "!?".includes(value.charAt(value.length - 1))
		? value.slice(0, -1)
		: value;
	const partList = namePathSeparatorList
		.reduce((text, separator) => text.replaceAll(separator, decimalPoint), bare)
		.split(decimalPoint);
	return partList.length > 1 && partList.every(isName);
};

const isPath = (value: string): boolean =>
	pathPrefixList.some((prefix) => value.startsWith(prefix)) ||
	value.includes(urlMark);

const isHex = (text: string): boolean =>
	hexPrefixList.some((prefix) => text.startsWith(prefix)) &&
	text.length > 2 &&
	isEvery(text.slice(2), `${hexDigit}_`);

const isExponent = (text: string): boolean => {
	const unsigned = numberSignList.includes(text.charAt(0))
		? text.slice(1)
		: text;
	return unsigned !== "" && isEvery(unsigned, digit);
};

const isMantissa = (text: string): boolean => {
	const [whole = "", fraction, ...rest] = text.split(decimalPoint);
	return (
		digit.includes(whole.charAt(0)) &&
		whole !== "" &&
		isEvery(whole, numberPart) &&
		(fraction === undefined ||
			(fraction !== "" && isEvery(fraction, numberPart))) &&
		rest.length === 0
	);
};

const isDecimal = (text: string): boolean => {
	const exponentAt = [...text].findIndex((character) =>
		exponentSignList.includes(character),
	);
	return exponentAt === -1
		? isMantissa(text)
		: isMantissa(text.slice(0, exponentAt)) &&
				isExponent(text.slice(exponentAt + 1));
};

const isBareNumber = (text: string): boolean => isHex(text) || isDecimal(text);

const isNumber = (value: string): boolean => {
	const unsigned = numberSignList.includes(value.charAt(0))
		? value.slice(1)
		: value;
	return Array.from({ length: unitLimit + 1 }, (_, size) => size).some(
		(size) =>
			isEvery(unsigned.slice(unsigned.length - size), letter) &&
			isBareNumber(unsigned.slice(0, unsigned.length - size)),
	);
};

const isCode = (value: string): boolean =>
	isWord(value) ||
	isNumber(value) ||
	isNamePath(value) ||
	isPath(value) ||
	codeSignList.some((sign) => value.includes(sign));

const isSpacedKept = (match: RegExpExecArray): boolean => {
	const value = valueOfMatch(match);
	const isQuoted = (match.groups?.quote ?? "") !== "";
	return !isFixture(value) && (isQuoted || !isCode(value));
};

const placeListOf = (part: string, pattern: Pattern): Place[] =>
	[...part.matchAll(pattern.regex)].filter(pattern.isKept).map(pattern.placeOf);

const detectorList: Detector[] = [
	{
		kind: SecretKind.awsAccessKeyId,
		isExtended: true,
		placeListOf: (part) =>
			placeListOf(part, {
				regex: accessKeyIdPattern,
				isKept: isAny,
				placeOf: wholePlaceOf,
			}),
	},
	{
		kind: SecretKind.awsSecretAccessKey,
		isExtended: true,
		placeListOf: (part) =>
			placeListOf(part, {
				regex: secretAccessKeyPattern,
				isKept: isAny,
				placeOf: secretAccessKeyPlaceOf,
			}),
	},
	{
		kind: SecretKind.awsSessionToken,
		isExtended: true,
		placeListOf: (part) =>
			placeListOf(part, {
				regex: sessionTokenPattern,
				isKept: isAny,
				placeOf: valuePlaceOf,
			}),
	},
	{
		kind: SecretKind.urlPassword,
		isExtended: false,
		placeListOf: urlPlaceListOf,
	},
	{
		kind: SecretKind.goMysqlDsnPassword,
		isExtended: false,
		placeListOf: dsnPlaceListOf,
	},
	{
		kind: SecretKind.privateKey,
		isExtended: false,
		placeListOf: markerPlaceListOf,
	},
	{
		kind: SecretKind.githubToken,
		isExtended: true,
		placeListOf: (part) =>
			placeListOf(part, {
				regex: githubTokenPattern,
				isKept: isAny,
				placeOf: wholePlaceOf,
			}),
	},
	{
		kind: SecretKind.slackToken,
		isExtended: true,
		placeListOf: (part) =>
			placeListOf(part, {
				regex: slackTokenPattern,
				isKept: isAny,
				placeOf: wholePlaceOf,
			}),
	},
	{
		kind: SecretKind.stripeLiveKey,
		isExtended: true,
		placeListOf: (part) =>
			placeListOf(part, {
				regex: stripeLiveKeyPattern,
				isKept: isAny,
				placeOf: wholePlaceOf,
			}),
	},
	{
		kind: SecretKind.googleApiKey,
		isExtended: true,
		placeListOf: (part) =>
			placeListOf(part, {
				regex: googleApiKeyPattern,
				isKept: isAny,
				placeOf: wholePlaceOf,
			}),
	},
	{
		kind: SecretKind.anthropicOrOpenaiApiKey,
		isExtended: true,
		placeListOf: (part) =>
			placeListOf(part, {
				regex: anthropicOrOpenaiApiKeyPattern,
				isKept: isAny,
				placeOf: wholePlaceOf,
			}),
	},
	{
		kind: SecretKind.passwordLiteral,
		isExtended: true,
		placeListOf: (part) =>
			placeListOf(part, {
				regex: passwordLiteralPattern,
				isKept: isFixtureDropped,
				placeOf: valuePlaceOf,
			}),
	},
	{
		kind: SecretKind.envFileSecret,
		isExtended: true,
		placeListOf: (part) => [
			...placeListOf(part, {
				regex: envFileSecretPattern,
				isKept: isFixtureDropped,
				placeOf: valuePlaceOf,
			}),
			...placeListOf(part, {
				regex: spacedEnvFileSecretPattern,
				isKept: isSpacedKept,
				placeOf: valuePlaceOf,
			}),
		],
	},
];

const maskOf = (part: string): string => {
	const place = fixtureVariable.exec(part)?.indices?.groups?.value;
	if (place === undefined) {
		return part;
	}
	const [start, end] = place;
	return `${part.slice(0, start)}${maskSign.repeat(end - start)}${part.slice(end)}`;
};

const valueEndOf = (part: string, place: Place): number => {
	const open = part.charAt(place.start - 1);
	if (open === quote || open === singleQuote) {
		const close = part.indexOf(open, place.start);
		return close === -1 ? part.length : Math.max(close, place.end);
	}
	let end = place.end;
	while (end < part.length && !valueStopSign.includes(part.charAt(end))) {
		end += 1;
	}
	return end;
};

const extendedOf = (part: string, params: ExtendParams): Place =>
	params.detector.isExtended
		? { start: params.place.start, end: valueEndOf(part, params.place) }
		: params.place;

const isMark = (part: string, place: Place): boolean =>
	part.startsWith(redactedPrefix, place.start);

const partFoundListOf = (part: string, params: PartParams): Found[] => {
	const masked = maskOf(part);
	return detectorList.flatMap((detector) =>
		detector
			.placeListOf(masked)
			.map((place) => extendedOf(part, { detector, place }))
			.filter((place) => !isMark(part, place))
			.map((place) => ({
				kind: detector.kind,
				order: kindOrder.indexOf(detector.kind),
				start: params.offset + place.start,
				end: params.offset + place.end,
				lineStart: params.lineStart,
			})),
	);
};

const appendAll = (target: Found[], source: Found[]): void => {
	for (const found of source) {
		target.push(found);
	}
};

const lineFoundListOf = (line: string, lineStart: number): Found[] => {
	const foundList: Found[] = [];
	let offset = lineStart;
	for (const part of line.split(nul)) {
		if (part.length >= shortestMatch) {
			appendAll(foundList, partFoundListOf(part, { offset, lineStart }));
		}
		offset += part.length + 1;
	}
	return foundList;
};

export const foundListOf = (text: string): Found[] => {
	const foundList: Found[] = [];
	let viewAt = 0;
	for (const line of z.parse(Text, text).split(lineFeed)) {
		appendAll(foundList, lineFoundListOf(line, viewAt));
		viewAt += line.length + 1;
	}
	return foundList;
};
