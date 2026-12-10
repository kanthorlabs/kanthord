import { closeSync, constants, fstatSync, openSync, readSync } from "node:fs";
import { fromMarkdown } from "mdast-util-from-markdown";
import { z } from "zod";
import { errorListOf, KanthordError } from "../error.ts";
import { hasText } from "../text.ts";
import { type ReasonOf, withReason } from "./reason.ts";
import { type RecordDefinition, readRecord } from "./record.ts";
import { SectionText } from "./section.ts";

export const Door = {
	oneWay: "one-way",
	twoWay: "two-way",
} as const;
export type Door = (typeof Door)[keyof typeof Door];

export interface Decision {
	door: Door;
	text: string;
}

export const OutputVerdict = {
	incorrect: -3,
	blocker: -2,
	remaining: -1,
	finished: 1,
} as const;
export type OutputVerdict = (typeof OutputVerdict)[keyof typeof OutputVerdict];

export const OutputErrorCode = {
	fileMissing: "error.output.file.missing",
	fileSymbolicLink: "error.output.file.symbolic_link",
	fileNotAFile: "error.output.file.not_a_file",
	fileTooLarge: "error.output.file.too_large",
	verdictBlocker: "error.output.verdict.blocker",
	verdictRemaining: "error.output.verdict.remaining",
	verdictIncorrect: "error.output.verdict.incorrect",
} as const;
export type OutputErrorCode =
	(typeof OutputErrorCode)[keyof typeof OutputErrorCode];

export const verdictErrorCodeByVerdict: ReadonlyMap<
	OutputVerdict,
	OutputErrorCode
> = new Map<OutputVerdict, OutputErrorCode>([
	[OutputVerdict.blocker, OutputErrorCode.verdictBlocker],
	[OutputVerdict.remaining, OutputErrorCode.verdictRemaining],
	[OutputVerdict.incorrect, OutputErrorCode.verdictIncorrect],
]);

export const outputFileByteLimit = 1024 * 1024;

export class OutputFileError extends KanthordError {}

export interface OutputCheck {
	verdict: OutputVerdict;
	errorList: KanthordError[];
}

type Node = ReturnType<typeof fromMarkdown>["children"][number];

interface ListKind {
	type: "list";
}

type List = Extract<Node, ListKind>;

type ListItem = List["children"][number];

interface SystemError {
	code: string;
}

const doorSeparator = ":";
const symbolicLinkReason = "ELOOP";
const openFlag =
	constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK;

const listOf = (text: string): List | undefined => {
	const [first, ...rest] = fromMarkdown(text).children;
	return first?.type === "list" && rest.length === 0 ? first : undefined;
};

const decisionOf = (text: string, item: ListItem): Decision | undefined => {
	const start = item.children[0]?.position?.start.offset;
	const itemText =
		start === undefined
			? ""
			: text.slice(start, item.position?.end.offset).trim();
	const door = Object.values(Door).find((candidate) =>
		itemText.startsWith(`${candidate}${doorSeparator}`),
	);
	const decision =
		door === undefined
			? ""
			: itemText.slice(door.length + doorSeparator.length).trim();
	return door === undefined || decision === ""
		? undefined
		: { door, text: decision };
};

const decisionReasonOf: ReasonOf = (text) => {
	if (!hasText(text)) {
		return undefined;
	}
	const list = listOf(text);
	if (list === undefined) {
		return "not_a_list";
	}
	return list.children.every((item) => decisionOf(text, item) !== undefined)
		? undefined
		: "missing_door";
};

export const DecisionList = withReason(SectionText, decisionReasonOf);

export const decisionListOf = (text: string): Decision[] =>
	(listOf(text)?.children ?? []).flatMap(
		(item) => decisionOf(text, item) ?? [],
	);

export const Output = z.strictObject({
	summary: SectionText,
	decision: DecisionList.nullable(),
	remaining: SectionText.nullable(),
	blocker: SectionText.nullable(),
	suggestion: SectionText.nullable(),
});
export type Output = z.infer<typeof Output>;

export const outputDefinition: RecordDefinition<Output> = {
	entity: "output",
	schema: Output,
	sectionList: ["summary", "decision", "remaining", "blocker", "suggestion"],
};

export const readOutput = (text: string): Output =>
	readRecord(outputDefinition, text);

const verdictOfOutput = (output: Output): OutputVerdict => {
	if (output.blocker !== null) {
		return OutputVerdict.blocker;
	}
	return output.remaining === null
		? OutputVerdict.finished
		: OutputVerdict.remaining;
};

export const outputVerdictOf = (text: string | undefined): OutputVerdict => {
	if (text === undefined) {
		return OutputVerdict.incorrect;
	}
	try {
		return verdictOfOutput(readOutput(text));
	} catch (error) {
		errorListOf(error);
		return OutputVerdict.incorrect;
	}
};

const isSystemError = (error: unknown): error is SystemError =>
	error instanceof Error && "code" in error && typeof error.code === "string";

const openOutputFile = (path: string): number => {
	try {
		return openSync(path, openFlag);
	} catch (cause) {
		const reason = isSystemError(cause) ? cause.code : "";
		throw new OutputFileError(
			reason === symbolicLinkReason
				? OutputErrorCode.fileSymbolicLink
				: OutputErrorCode.fileMissing,
			{ cause, detail: { reason } },
		);
	}
};

const tooLarge = (): OutputFileError =>
	new OutputFileError(OutputErrorCode.fileTooLarge, {
		detail: { limit: outputFileByteLimit },
	});

const readDescriptor = (descriptor: number): string => {
	const stat = fstatSync(descriptor);
	if (!stat.isFile()) {
		throw new OutputFileError(OutputErrorCode.fileNotAFile);
	}
	if (stat.size > outputFileByteLimit) {
		throw tooLarge();
	}
	const buffer = Buffer.alloc(outputFileByteLimit + 1);
	let length = 0;
	let count = -1;
	while (count !== 0 && length < buffer.length) {
		count = readSync(descriptor, buffer, length, buffer.length - length, null);
		length += count;
	}
	if (length > outputFileByteLimit) {
		throw tooLarge();
	}
	return buffer.subarray(0, length).toString("utf8");
};

export const readOutputFile = (path: string): string => {
	const descriptor = openOutputFile(path);
	try {
		return readDescriptor(descriptor);
	} finally {
		closeSync(descriptor);
	}
};

export const checkOutputFile = (path: string): OutputCheck => {
	try {
		return {
			verdict: verdictOfOutput(readOutput(readOutputFile(path))),
			errorList: [],
		};
	} catch (error) {
		return { verdict: OutputVerdict.incorrect, errorList: errorListOf(error) };
	}
};

export const EventType = {
	session: "session",
	messageEnd: "message_end",
	turnEnd: "turn_end",
	toolExecutionStart: "tool_execution_start",
	toolExecutionUpdate: "tool_execution_update",
	toolExecutionEnd: "tool_execution_end",
	agentSettled: "agent_settled",
} as const;
export type EventType = (typeof EventType)[keyof typeof EventType];

const totalTokenKey = "totalTokens";
const TokenCount = z.int().min(0);

export const EventUsage = z.looseObject({
	input: TokenCount,
	output: TokenCount,
	cacheRead: TokenCount,
	cacheWrite: TokenCount,
	[totalTokenKey]: TokenCount,
	cost: z.looseObject({ total: z.number().min(0) }),
});

export const SessionHeaderLine = z.looseObject({
	type: z.literal(EventType.session),
	version: z.int(),
	id: z.string().min(1),
	timestamp: z.string().min(1),
	cwd: z.string().min(1),
});

export const MessageEndLine = z.looseObject({
	type: z.literal(EventType.messageEnd),
	message: z.looseObject({ role: z.string() }),
});

export const TurnEndLine = z.looseObject({
	type: z.literal(EventType.turnEnd),
	message: z.looseObject({ role: z.string(), usage: EventUsage }),
});

export const ToolExecutionStartLine = z.looseObject({
	type: z.literal(EventType.toolExecutionStart),
	toolCallId: z.string(),
	toolName: z.string(),
});

export const ToolExecutionEndLine = z.looseObject({
	type: z.literal(EventType.toolExecutionEnd),
	toolCallId: z.string(),
	toolName: z.string(),
	isError: z.boolean(),
	durationMs: z.number().min(0).optional(),
});

export const AgentSettledLine = z.looseObject({
	type: z.literal(EventType.agentSettled),
	aborted: z.boolean(),
});
