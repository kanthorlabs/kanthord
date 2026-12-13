import { z } from "zod";
import { KanthordError } from "../error.ts";
import { digit, isEvery, letter } from "../text.ts";

export class SecretError extends KanthordError {}

export const ErrorCode = {
	readRefused: "error.secret.read.refused",
	scanFailed: "error.secret.scan.failed",
} as const;

export type ErrorCode = (typeof ErrorCode)[keyof typeof ErrorCode];

export const ScanFailedDetail = z.strictObject({
	code: z.literal(ErrorCode.scanFailed),
	detail: z.strictObject({ tool: z.string().min(1) }),
});

export type ScanFailedDetail = z.infer<typeof ScanFailedDetail>;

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

interface Place {
	start: number;
	end: number;
}

export const redactedPrefix = "redacted.secret.";

export const redactedMarkOf = (kind: SecretKind): string =>
	`${redactedPrefix}${z.parse(z.enum(SecretKind), kind)}`;

const isOrdered = (place: Place): boolean => place.start < place.end;

export const SecretMatch = z
	.strictObject({
		kind: z.enum(SecretKind),
		line: z.int().positive(),
		start: z.int().nonnegative(),
		end: z.int().positive(),
	})
	.refine(isOrdered, {
		message: "The value of a match starts before it ends.",
		path: ["end"],
	});

export type SecretMatch = z.infer<typeof SecretMatch>;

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

interface Found {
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

interface View extends Decoded {
	viewStartList: number[];
}

interface Builder {
	partList: string[];
	runList: Run[];
	viewAt: number;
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

interface CopyParams extends Place {
	text: string;
}

interface DecodedParams {
	decoded: Decoded;
	originStart: number;
}

interface ExtendParams {
	detector: Detector;
	place: Place;
}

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

const whitespace = " \t\n\v\f\r";
const lineFeed = "\n";
const nul = "\0";
const quote = '"';
const singleQuote = "'";
const backslash = "\\";
const valueStopSign = `${whitespace}"'\`,;`;
const shortestMatch = 9;
const secretAccessKeySize = 40;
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
const keyFence = "-----";
const keyBegin = `${keyFence}BEGIN `;
const keyEnd = `${keyFence}END `;
const keyLabel = "PRIVATE KEY";
const keyLabelCharacter = `ABCDEFGHIJKLMNOPQRSTUVWXYZ${digit} `;
const base64Character = `${letter}${digit}+/=`;
const strongRun = 40;
const markerRun = 24;
const formLineLimit = 512;
const gapLimit = 3;
const diffSignList = [" ", "+", "-"];
const formSignList = [":", "-"];
const headerSeparator = ": ";
const headerNameCharacter = `${letter}${digit}-`;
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

// allow-regex: the user, the password and the host of kind 4 of `scan.sh` line 35, read from a fixed place after `://` (R46)
const urlTail =
	/[^/ \t\n\v\f\r:@"']+:(?<password>[^/ \t\n\v\f\r@"'$<]+)@[^/ \t\n\v\f\r:?#"'),]+/dy;

// allow-regex: the host of kind 5 of `scan.sh` line 36, read from a fixed place at `@tcp(` or `@unix(` (R46)
const dsnTail = /@(?:tcp|unix)\([^): \t\n\v\f\r]+/y;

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

const isFixture = (value: string): boolean =>
	fixturePrefixList.some((prefix) => value.startsWith(prefix));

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

const passwordPlaceOf = (tail: RegExpExecArray): Place => {
	const [start, end] = tail.indices?.groups?.password ?? [0, 0];
	return { start, end };
};

const urlPlaceListOf = (line: string): Place[] => {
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

const dsnPlaceListOf = (line: string): Place[] => {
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

const markerPlaceListOf = (part: string): Place[] => {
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

const spanAt = (view: View, position: number): Place => {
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

const viewOf = (text: string): View => {
	const decoded = literalDecoded(text, 1);
	return { ...decoded, viewStartList: startListOf(decoded.runList) };
};

const originStartOf = (view: View, position: number): number =>
	position >= view.text.length
		? (view.runList.at(-1)?.originEnd ?? 0)
		: spanAt(view, position).start;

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

const withKeyPlace = (text: string, foundList: Found[]): Found[] => {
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

const lineFeedListOf = (text: string): number[] => {
	const lineFeedList: number[] = [];
	let at = text.indexOf(lineFeed);
	while (at !== -1) {
		lineFeedList.push(at);
		at = text.indexOf(lineFeed, at + 1);
	}
	return lineFeedList;
};

const viewFoundListOf = (view: View): Found[] => {
	const foundList: Found[] = [];
	let viewAt = 0;
	for (const line of view.text.split(lineFeed)) {
		appendAll(foundList, lineFoundListOf(line, viewAt));
		viewAt += line.length + 1;
	}
	return withKeyPlace(view.text, foundList);
};

const byOrder = (left: SecretMatch, right: SecretMatch): number =>
	kindOrder.indexOf(left.kind) - kindOrder.indexOf(right.kind) ||
	left.line - right.line ||
	left.start - right.start;

export const secretMatchListOf = (text: string): SecretMatch[] => {
	const input = z.parse(z.string(), text);
	const view = viewOf(input);
	const lineFeedList = lineFeedListOf(input);
	return viewFoundListOf(view)
		.map((found) =>
			SecretMatch.parse({
				kind: found.kind,
				line:
					lastAtOrBefore(
						lineFeedList,
						originStartOf(view, found.lineStart) - 1,
					) + 2,
				start: spanAt(view, found.start).start,
				end: spanAt(view, found.end - 1).end,
			}),
		)
		.sort(byOrder);
};

const byStart = (left: SecretMatch, right: SecretMatch): number =>
	left.start - right.start ||
	kindOrder.indexOf(left.kind) - kindOrder.indexOf(right.kind);

const mergedOf = (matchList: SecretMatch[]): SecretMatch[] => {
	const mergedList: SecretMatch[] = [];
	for (const match of matchList.toSorted(byStart)) {
		const last = mergedList.at(-1);
		if (last !== undefined && match.start < last.end) {
			last.end = Math.max(last.end, match.end);
			last.kind =
				kindOrder.indexOf(match.kind) < kindOrder.indexOf(last.kind)
					? match.kind
					: last.kind;
			continue;
		}
		mergedList.push({ ...match });
	}
	return mergedList;
};

export const redactSecret = (text: string): string => {
	const input = z.parse(z.string(), text);
	const partList: string[] = [];
	let at = 0;
	for (const match of mergedOf(secretMatchListOf(input))) {
		partList.push(input.slice(at, match.start), redactedMarkOf(match.kind));
		at = match.end;
	}
	partList.push(input.slice(at));
	return partList.join("");
};
