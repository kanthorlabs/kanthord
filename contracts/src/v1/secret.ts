import { z } from "zod";
import { KanthordError } from "../error.ts";
import { digit, isEvery, letter } from "../text.ts";

export class SecretError extends KanthordError {}

export const ErrorCode = {
	readRefused: "error.secret.read.refused",
	scanFailed: "error.secret.scan.failed",
} as const;

export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode];

export const SecretKind = {
	awsAccessKeyId: "aws_access_key_id",
	awsSecretAccessKey: "aws_secret_access_key",
	awsSessionToken: "aws_session_token",
	urlPassword: "url_password",
	goMysqlDsnPassword: "go_mysql_dsn_password",
	privateKey: "private_key",
	githubToken: "github_token",
	slackToken: "slack_token",
	stripeLiveKey: "stripe_live_key",
	googleApiKey: "google_api_key",
	anthropicOrOpenaiApiKey: "anthropic_or_openai_api_key",
	passwordLiteral: "password_literal",
	envFileSecret: "env_file_secret",
} as const;

export type SecretKind = (typeof SecretKind)[keyof typeof SecretKind];

export const SecretMatch = z.strictObject({
	kind: z.enum(SecretKind),
	line: z.int().positive(),
});

export type SecretMatch = z.infer<typeof SecretMatch>;

interface Detector {
	kind: SecretKind;
	indexListOf: (part: string) => number[];
}

interface Pattern {
	regex: RegExp;
	isKept: (match: RegExpExecArray) => boolean;
}

interface Found {
	kind: SecretKind;
	order: number;
	index: number;
}

interface Walk {
	line: string;
	lastEnd: number;
}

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

interface Segment {
	viewStart: number;
	originStart: number;
	isCopy: boolean;
}

interface View {
	text: string;
	segmentList: Segment[];
	viewStartList: number[];
}

const whitespace = " \t\n\v\f\r";
const lineFeed = "\n";
const nul = "\0";
const quote = '"';
const backslash = "\\";
const shortestMatch = 9;
const maskSign = "<";
const depthLimit = 6;
const unitLimit = 3;
const fixturePrefixList = ["debug_", "test_"];
const localHostSet = new Set(["localhost", "127.0.0.1"]);
const privateHostPrefix = "192.168.";
const privateHostPartLimit = 3;
const urlMark = "://";
const dsnMarkList = ["@tcp(", "@unix("];
const dsnHostPrefixList = ["tcp(", "unix("];
const codeSignList = ["(", "[", "{", "$", "<", ",", ";"];
const namePathSeparatorList = ["::", "->"];
const pathPrefixList = ["/", "./", "../", "~/"];
const hexDigit = `${digit}abcdefABCDEF`;
const hexPrefixList = ["0x", "0X"];
const exponentSignList = ["e", "E"];
const numberSignList = ["+", "-"];
const decimalPoint = ".";
const numberPart = `${digit}_`;
const nameCharacter = `${letter}${digit}_`;
const schemeCharacter = `${letter}${digit}+.-`;
const userExcluded = `/${whitespace}:@"'`;
const passwordExcluded = `/${whitespace}@"'$<`;
const kindOrder: SecretKind[] = Object.values(SecretKind);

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

// allow-regex: the value of the first fixture variable of a line, which `scan.sh` line 11 masks, after a separator of R43
const fixtureVariable =
	/(?<=^|[ \t\n\v\f\r:|>+\-"'`])(?:E2E_|TEST_|DEBUG_)[A-Za-z0-9_]*(?:=|:[ \t\n\v\f\r]+)(?<value>"[^"]*"|'[^']*'|[^ \t\n\v\f\r]*)/d;

// allow-regex: kind 1 of `scan.sh` line 32
const accessKeyIdPattern = /\b(?:AKIA|ASIA|ABIA|ACCA)[A-Z0-9]{16}\b/g;

// allow-regex: kind 2 of `scan.sh` line 33
const secretAccessKeyPattern =
	/aws_?secret_?(?:access_?)?key["']?[ \t\n\v\f\r]*[:=][ \t\n\v\f\r]*["']?[A-Za-z0-9/+=]{40}/gi;

// allow-regex: kind 3 of `scan.sh` line 34
const sessionTokenPattern =
	/aws_?session_?token["']?[ \t\n\v\f\r]*[:=][ \t\n\v\f\r]*["']?[A-Za-z0-9/+=]{100,}/gi;

// allow-regex: the user, the password and the host of kind 4 of `scan.sh` line 35, read from a fixed place after `://` (R46)
const urlTail =
	/[^/ \t\n\v\f\r:@"']+:(?<password>[^/ \t\n\v\f\r@"'$<]+)@[^/ \t\n\v\f\r:?#"'),]+/y;

// allow-regex: the host of kind 5 of `scan.sh` line 36, read from a fixed place at `@tcp(` or `@unix(` (R46)
const dsnTail = /@(?:tcp|unix)\([^): \t\n\v\f\r]+/y;

// allow-regex: kind 6, a marker line of a private key with a label of R40
const privateKeyPattern =
	/-----(?:BEGIN|END) [A-Z0-9 ]*PRIVATE KEY[A-Z0-9 ]*-----/g;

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
	/(?:password|passwd|secret|api_?key|access_?token|auth_?token)["']?[ \t\n\v\f\r]*[:=][ \t\n\v\f\r]*["'](?<value>[^"' \t\n\v\f\r$<{][^"' \t\n\v\f\r]{7,})["']/gi;

// allow-regex: kind 13 of `scan.sh` line 44, after a separator of R43
const envFileSecretPattern =
	/(?<=^|[ \t\n\v\f\r:|>+\-"'`])[A-Z0-9_]*(?:PASSWORD|PASSWD|SECRET|TOKEN|API_KEY|PRIVATE_KEY)=["']?(?<value>[^ \t\n\v\f\r$"'{<]{8,})/g;

// allow-regex: the second form of kind 13, `NAME : value` and `NAME = value` of R43
const spacedEnvFileSecretPattern =
	/(?<=^|[ \t\n\v\f\r:|>+\-"'`])[A-Z0-9_]*(?:PASSWORD|PASSWD|SECRET|TOKEN|API_KEY|PRIVATE_KEY)(?:[ \t\n\v\f\r]*:[ \t\n\v\f\r]+|[ \t\n\v\f\r]+=[ \t\n\v\f\r]*|=[ \t\n\v\f\r]+)(?<quote>["']?)(?<value>[^ \t\n\v\f\r"'$<{][^ \t\n\v\f\r"']{7,})\k<quote>[ \t\n\v\f\r]*(?:(?:#|\/\/).*)?$/gs;

const isFixture = (value: string): boolean =>
	fixturePrefixList.some((prefix) => value.startsWith(prefix));

const valueOfMatch = (match: RegExpExecArray): string =>
	match.groups?.value ?? "";

const isAny = (): boolean => true;

const isFixtureDropped = (match: RegExpExecArray): boolean =>
	!isFixture(valueOfMatch(match));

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

const indexListOf = (part: string, pattern: Pattern): number[] =>
	[...part.matchAll(pattern.regex)]
		.filter(pattern.isKept)
		.map((match) => match.index);

const regexIndexListOf = (part: string, regex: RegExp): number[] =>
	indexListOf(part, { regex, isKept: isAny });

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

const isLetter = (character: string): boolean =>
	character !== "" && letter.includes(character);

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

const urlIndexListOf = (line: string): number[] => {
	const walk: Walk = { line, lastEnd: 0 };
	const indexList: number[] = [];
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
			indexList.push(start);
		}
		if (tail !== null) {
			walk.lastEnd = end;
		}
		at = line.indexOf(urlMark, Math.max(at + 1, walk.lastEnd));
	}
	return indexList;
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

const dsnIndexListOf = (line: string): number[] => {
	const walk: Walk = { line, lastEnd: 0 };
	const indexList: number[] = [];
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
			indexList.push(start);
		}
		if (tail !== null) {
			walk.lastEnd = end;
		}
		at = dsnAnchorOf(line, Math.max(at + 1, walk.lastEnd));
	}
	return indexList;
};

const detectorList: Detector[] = [
	{
		kind: SecretKind.awsAccessKeyId,
		indexListOf: (part) => regexIndexListOf(part, accessKeyIdPattern),
	},
	{
		kind: SecretKind.awsSecretAccessKey,
		indexListOf: (part) => regexIndexListOf(part, secretAccessKeyPattern),
	},
	{
		kind: SecretKind.awsSessionToken,
		indexListOf: (part) => regexIndexListOf(part, sessionTokenPattern),
	},
	{ kind: SecretKind.urlPassword, indexListOf: urlIndexListOf },
	{ kind: SecretKind.goMysqlDsnPassword, indexListOf: dsnIndexListOf },
	{
		kind: SecretKind.privateKey,
		indexListOf: (part) => regexIndexListOf(part, privateKeyPattern),
	},
	{
		kind: SecretKind.githubToken,
		indexListOf: (part) => regexIndexListOf(part, githubTokenPattern),
	},
	{
		kind: SecretKind.slackToken,
		indexListOf: (part) => regexIndexListOf(part, slackTokenPattern),
	},
	{
		kind: SecretKind.stripeLiveKey,
		indexListOf: (part) => regexIndexListOf(part, stripeLiveKeyPattern),
	},
	{
		kind: SecretKind.googleApiKey,
		indexListOf: (part) => regexIndexListOf(part, googleApiKeyPattern),
	},
	{
		kind: SecretKind.anthropicOrOpenaiApiKey,
		indexListOf: (part) =>
			regexIndexListOf(part, anthropicOrOpenaiApiKeyPattern),
	},
	{
		kind: SecretKind.passwordLiteral,
		indexListOf: (part) =>
			indexListOf(part, {
				regex: passwordLiteralPattern,
				isKept: isFixtureDropped,
			}),
	},
	{
		kind: SecretKind.envFileSecret,
		indexListOf: (part) => [
			...indexListOf(part, {
				regex: envFileSecretPattern,
				isKept: isFixtureDropped,
			}),
			...indexListOf(part, {
				regex: spacedEnvFileSecretPattern,
				isKept: isSpacedKept,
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

const partFoundListOf = (part: string): Found[] => {
	const masked = maskOf(part);
	return detectorList.flatMap((detector) =>
		detector.indexListOf(masked).map((index) => ({
			kind: detector.kind,
			order: kindOrder.indexOf(detector.kind),
			index,
		})),
	);
};

const lineFoundListOf = (line: string): Found[] =>
	line
		.split(nul)
		.filter((part) => part.length >= shortestMatch)
		.flatMap(partFoundListOf);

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

const decode = (content: string): string => {
	const partList: string[] = [];
	let at = 0;
	let slash = content.indexOf(backslash);
	while (slash !== -1) {
		const step = escapeAt(content, slash);
		partList.push(content.slice(at, slash), step.character);
		at = slash + step.size;
		slash = content.indexOf(backslash, at);
	}
	partList.push(content.slice(at));
	return partList.join("");
};

const decodeDeep = (content: string, depth: number): string => {
	const decoded = decode(content);
	return depth >= depthLimit ? decoded : decodeLiteral(decoded, depth + 1);
};

const decodeLiteral = (text: string, depth: number): string => {
	const partList: string[] = [];
	let at = 0;
	for (const literal of literalListOf(text)) {
		partList.push(
			text.slice(at, literal.open + 1),
			decodeDeep(text.slice(literal.open + 1, literal.close), depth),
		);
		at = literal.close;
	}
	partList.push(text.slice(at));
	return partList.join("");
};

const viewOf = (text: string): View => {
	const partList: string[] = [];
	const segmentList: Segment[] = [];
	let at = 0;
	let viewAt = 0;
	for (const literal of literalListOf(text)) {
		const copy = text.slice(at, literal.open + 1);
		const decoded = decodeDeep(text.slice(literal.open + 1, literal.close), 1);
		segmentList.push(
			{ viewStart: viewAt, originStart: at, isCopy: true },
			{
				viewStart: viewAt + copy.length,
				originStart: literal.open + 1,
				isCopy: false,
			},
		);
		partList.push(copy, decoded);
		viewAt += copy.length + decoded.length;
		at = literal.close;
	}
	segmentList.push({ viewStart: viewAt, originStart: at, isCopy: true });
	partList.push(text.slice(at));
	return {
		text: partList.join(""),
		segmentList,
		viewStartList: segmentList.map((segment) => segment.viewStart),
	};
};

const lastAtOrBefore = (sortedList: number[], value: number): number => {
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

const originOf = (view: View, position: number): number => {
	const segment =
		view.segmentList[lastAtOrBefore(view.viewStartList, position)];
	if (segment === undefined) {
		return position;
	}
	return segment.isCopy
		? segment.originStart + position - segment.viewStart
		: segment.originStart;
};

const lineFeedListOf = (text: string): number[] => {
	const lineFeedList: number[] = [];
	let at = text.indexOf(lineFeed);
	while (at !== -1) {
		lineFeedList.push(at);
		at = text.indexOf(lineFeed, at + 1);
	}
	return lineFeedList;
};

const byOrder = (left: Found & SecretMatch, right: Found & SecretMatch) =>
	left.order - right.order || left.line - right.line;

export const secretMatchListOf = (text: string): SecretMatch[] => {
	const input = z.string().parse(text);
	const view = viewOf(input);
	const lineFeedList = lineFeedListOf(input);
	const lineList: (Found & SecretMatch)[][] = [];
	let viewAt = 0;
	for (const line of view.text.split(lineFeed)) {
		const number = lastAtOrBefore(lineFeedList, originOf(view, viewAt) - 1) + 2;
		lineList.push(
			lineFoundListOf(line).map((found) => ({ ...found, line: number })),
		);
		viewAt += line.length + 1;
	}
	return lineList
		.flat()
		.toSorted(byOrder)
		.map((found) => SecretMatch.parse({ kind: found.kind, line: found.line }));
};
