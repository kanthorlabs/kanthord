import { constants } from "node:fs";
import { type FileHandle, open, realpath } from "node:fs/promises";
import { join } from "node:path";
import { fromMarkdown } from "mdast-util-from-markdown";
import { z } from "zod";
import { errorListOf, KanthordError } from "../error.ts";
import { hasText, Text } from "../text.ts";
import { type ReasonOf, reasonIssueListOf } from "./reason.ts";
import { RecordDefinition, readRecord } from "./record.ts";
import { LastSectionText, SectionText } from "./section.ts";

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
	fileMalformedPathname: "error.output.file.malformed_pathname",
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

export type ReadVerdict = Exclude<
	OutputVerdict,
	typeof OutputVerdict.incorrect
>;

export interface Output {
	readonly verdict: ReadVerdict;
}

export interface OutputDefinition<T extends Output>
	extends RecordDefinition<T> {}

export interface OutputCheck<T extends Output> {
	verdict: OutputVerdict;
	errors: KanthordError[];
	output: T | undefined;
}

export interface OutputSource<T extends Output> {
	read(location: string): Promise<T>;
	check(location: string): Promise<OutputCheck<T>>;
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

type OpenOutputFile = (
	directory: string,
	partList: string[],
) => Promise<FileHandle>;

const doorSeparator = ":";
const symbolicLinkReason = "ELOOP";
const notADirectoryReason = "ENOTDIR";
const pathnameSeparator = "/";
const nulCharacter = "\0";
const refusedPartSet = new Set(["", ".", ".."]);
const darwinNoFollowAny = 0x20000000;
const darwinOpenFlag =
	constants.O_RDONLY | constants.O_NONBLOCK | darwinNoFollowAny;
const linuxDirectoryFlag =
	constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW;
const linuxPartFlag =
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

export const DecisionList = SectionText.check((context) => {
	context.issues.push(
		...reasonIssueListOf(context.value, decisionReasonOf(context.value)),
	);
});

export const decisionListOf = (text: string): Decision[] => {
	const input = z.parse(Text, text);
	return (listOf(input)?.children ?? []).flatMap(
		(item) => decisionOf(input, item) ?? [],
	);
};

const CoderOutputFile = z.strictObject({
	summary: SectionText,
	decision: DecisionList.nullable(),
	remaining: SectionText.nullable(),
	blocker: SectionText.nullable(),
	suggestion: LastSectionText.nullable(),
});
type CoderOutputFile = z.infer<typeof CoderOutputFile>;

export interface CoderOutput extends CoderOutputFile, Output {}

const verdictOf = (file: CoderOutputFile): ReadVerdict => {
	if (file.blocker !== null) {
		return OutputVerdict.blocker;
	}
	return file.remaining === null
		? OutputVerdict.finished
		: OutputVerdict.remaining;
};

export const CoderOutput = CoderOutputFile.transform(
	(file): CoderOutput => ({ ...file, verdict: verdictOf(file) }),
);

export const CoderOutputValue = CoderOutputFile.extend({
	verdict: z.literal([
		OutputVerdict.finished,
		OutputVerdict.remaining,
		OutputVerdict.blocker,
	]),
});

export const coderOutputDefinition: OutputDefinition<CoderOutput> = {
	entity: "output",
	schema: CoderOutput,
	sectionList: ["summary", "decision", "remaining", "blocker", "suggestion"],
};

const isPathname = (pathname: string): boolean =>
	!pathname.includes(nulCharacter) &&
	pathname.split(pathnameSeparator).every((part) => !refusedPartSet.has(part));

export const Pathname = z
	.string()
	.refine(isPathname, { error: OutputErrorCode.fileMalformedPathname });

const isSystemError = (error: unknown): error is SystemError =>
	error instanceof Error && "code" in error && typeof error.code === "string";

const fileErrorOf = (cause: unknown): OutputFileError => {
	const reason = isSystemError(cause) ? cause.code : "";
	return new OutputFileError(
		reason === symbolicLinkReason
			? OutputErrorCode.fileSymbolicLink
			: OutputErrorCode.fileMissing,
		{ cause, detail: { reason } },
	);
};

const openFile = async (path: string, flag: number): Promise<FileHandle> => {
	try {
		return await open(path, flag);
	} catch (cause) {
		throw fileErrorOf(cause);
	}
};

const realPathOf = async (directory: string): Promise<string> => {
	try {
		return await realpath(directory);
	} catch (cause) {
		throw fileErrorOf(cause);
	}
};

const descriptorPathOf = (handle: FileHandle, part: string): string =>
	join("/proc/self/fd", String(handle.fd), part);

const openLinuxFile = (path: string): Promise<FileHandle> =>
	openFile(path, linuxPartFlag);

const directoryErrorOf = async (
	handle: FileHandle,
): Promise<OutputFileError | undefined> => {
	try {
		return (await handle.stat()).isDirectory()
			? undefined
			: new OutputFileError(OutputErrorCode.fileMissing, {
					detail: { reason: notADirectoryReason },
				});
	} catch (cause) {
		return fileErrorOf(cause);
	}
};

const openDirectoryPart = async (path: string): Promise<FileHandle> => {
	const partHandle = await openLinuxFile(path);
	const error = await directoryErrorOf(partHandle);
	if (error !== undefined) {
		await partHandle.close();
		throw error;
	}
	return partHandle;
};

const openOnDarwin: OpenOutputFile = async (directory, partList) =>
	openFile(join(await realPathOf(directory), ...partList), darwinOpenFlag);

const closedAfter = async (
	handle: FileHandle,
	opening: Promise<FileHandle>,
): Promise<FileHandle> => {
	try {
		return await opening;
	} finally {
		await handle.close();
	}
};

const openOnLinux: OpenOutputFile = async (directory, partList) => {
	let handle = await openFile(await realPathOf(directory), linuxDirectoryFlag);
	for (const name of partList.slice(0, -1)) {
		handle = await closedAfter(
			handle,
			openDirectoryPart(descriptorPathOf(handle, name)),
		);
	}
	return closedAfter(
		handle,
		openLinuxFile(descriptorPathOf(handle, partList.at(-1) ?? "")),
	);
};

const openOutputFileByPlatform: ReadonlyMap<string, OpenOutputFile> = new Map([
	["darwin", openOnDarwin],
	["linux", openOnLinux],
]);

const openOutputFileOf = (): OpenOutputFile => {
	const openOutputFile = openOutputFileByPlatform.get(process.platform);
	if (openOutputFile === undefined) {
		throw new Error(
			`the output file is read only on macOS and Linux, not on ${process.platform}`,
		);
	}
	return openOutputFile;
};

const partListOf = (pathname: string | undefined): string[] => {
	if (pathname === undefined || !isPathname(pathname)) {
		throw new OutputFileError(OutputErrorCode.fileMalformedPathname);
	}
	return pathname.split(pathnameSeparator);
};

const tooLarge = (): OutputFileError =>
	new OutputFileError(OutputErrorCode.fileTooLarge, {
		detail: { limit: outputFileByteLimit },
	});

const readHandle = async (handle: FileHandle): Promise<string> => {
	const stat = await handle.stat();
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
		count = (await handle.read(buffer, length, buffer.length - length, null))
			.bytesRead;
		length += count;
	}
	if (length > outputFileByteLimit) {
		throw tooLarge();
	}
	return buffer.subarray(0, length).toString("utf8");
};

export class FileOutputSource<T extends Output> implements OutputSource<T> {
	readonly #definition: OutputDefinition<T>;
	readonly #directory: string;

	constructor(definition: OutputDefinition<T>, directory: string) {
		z.parse(RecordDefinition, definition);
		this.#definition = definition;
		this.#directory = z.parse(Text, directory);
	}

	async read(location: string): Promise<T> {
		const partList = partListOf(z.safeParse(Text, location).data);
		const handle = await openOutputFileOf()(this.#directory, partList);
		try {
			return readRecord(this.#definition, await readHandle(handle));
		} finally {
			await handle.close();
		}
	}

	async check(location: string): Promise<OutputCheck<T>> {
		partListOf(z.safeParse(Text, location).data);
		try {
			const output = await this.read(location);
			return { verdict: output.verdict, errors: [], output };
		} catch (error) {
			return {
				verdict: OutputVerdict.incorrect,
				errors: errorListOf(error),
				output: undefined,
			};
		}
	}
}

export const EventType = {
	session: "session",
	messageEnd: "message_end",
	turnEnd: "turn_end",
	toolExecutionStart: "tool_execution_start",
	toolExecutionUpdate: "tool_execution_update",
	toolExecutionEnd: "tool_execution_end",
	entryAppended: "entry_appended",
	compactionEnd: "compaction_end",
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
	message: z.looseObject({ role: z.literal("assistant"), usage: EventUsage }),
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
	result: z.looseObject({
		content: z.array(z.looseObject({ text: z.string().optional() })),
		usage: EventUsage.optional(),
	}),
});

export const UsageEntryLine = z.looseObject({
	type: z.literal(EventType.entryAppended),
	entry: z.looseObject({
		type: z.literal("usage"),
		kind: z.string(),
		usage: EventUsage,
	}),
});

export const CompactionEndLine = z.looseObject({
	type: z.literal(EventType.compactionEnd),
	result: z.looseObject({ usage: EventUsage.optional() }).optional(),
});

export const AgentSettledLine = z.looseObject({
	type: z.literal(EventType.agentSettled),
	aborted: z.boolean(),
});
