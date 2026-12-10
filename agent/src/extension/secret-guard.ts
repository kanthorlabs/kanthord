import { constants } from "node:fs";
import { type FileHandle, open, realpath } from "node:fs/promises";
import { sep } from "node:path";
import { Worker } from "node:worker_threads";
import {
	type ExtensionContext,
	type ExtensionFactory,
	isToolCallEventType,
	type ToolCallEvent,
	type ToolCallEventResult,
	type ToolResultEvent,
	type ToolResultEventResult,
} from "@earendil-works/pi-coding-agent";
import { toLine } from "@kanthord/contracts/src/text.ts";
import {
	ScanFailedDetail,
	SecretError,
	ErrorCode as SecretErrorCode,
	SecretKind,
	SecretMatch,
} from "@kanthord/contracts/src/v1/secret.ts";
import { z } from "zod";
import { readPathOf } from "./read-path.ts";

export interface ScanParams {
	limit: number;
	signal?: AbortSignal;
}

export interface OutputScanner {
	scan: (textList: string[], params: ScanParams) => Promise<SecretMatch[][]>;
	redact: (textList: string[], params: ScanParams) => Promise<string[]>;
}

export interface GuardParams {
	scanner: OutputScanner;
}

interface RedactParams extends GuardParams, ScanParams {}

type ScanTask = "scan" | "redact";

interface TaskParams extends ScanParams {
	task: ScanTask;
}

interface Pending {
	settle: (value: unknown) => void;
	fail: (cause: unknown) => void;
}

interface Channel {
	worker: Worker;
	pendingMap: Map<number, Pending>;
}

interface Pool {
	channel: Channel | undefined;
	nextId: number;
}

interface TextCursor {
	textList: string[];
	at: number;
}

interface ResultText {
	contentList: string[];
	detailList: string[];
	structuredList: string[];
}

type ContentPart = ToolResultEvent["content"][number];

interface FileParams {
	path: string;
	signal: AbortSignal | undefined;
}

interface SecretItem {
	kind: SecretKind;
	line: number[];
}

const scanLimit = 10_000;
const sizeLimit = 32 * 1024 * 1024;
const lineLimit = 5;
const readTool = "read";
const scanWorker = new URL("./secret-scan.ts", import.meta.url);
const pool: Pool = { channel: undefined, nextId: 0 };
const exemptDirectorySet = new Set([
	"e2e",
	"test",
	"tests",
	"testdata",
	"__tests__",
]);
const exemptNameMarkList = [".test.", ".spec."];
const exemptNameEnding = "_test.go";

const ScanInput = z.strictObject({
	textList: z.array(z.string()),
	params: z.strictObject({
		task: z.enum(["scan", "redact"]),
		limit: z.int().positive(),
		signal: z.instanceof(AbortSignal).optional(),
	}),
});

const ReadPath = z.string().min(1);

const MatchListList = z.array(z.array(SecretMatch));

const TextList = z.array(z.string());

const Reply = z.strictObject({
	id: z.int().nonnegative(),
	result: z.unknown(),
});

const retire = (channel: Channel, cause: unknown): void => {
	if (pool.channel === channel) {
		pool.channel = undefined;
	}
	for (const pending of channel.pendingMap.values()) {
		pending.fail(cause);
	}
	channel.pendingMap.clear();
	void channel.worker.terminate();
};

const settle = (channel: Channel, message: unknown): void => {
	const reply = Reply.safeParse(message);
	const pending = reply.success
		? channel.pendingMap.get(reply.data.id)
		: undefined;
	if (!reply.success || pending === undefined) {
		retire(channel, reply.error);
		return;
	}
	channel.pendingMap.delete(reply.data.id);
	pending.settle(reply.data.result);
	if (channel.pendingMap.size === 0) {
		channel.worker.unref();
	}
};

const channelOf = (): Channel => {
	if (pool.channel !== undefined) {
		return pool.channel;
	}
	const channel: Channel = {
		worker: new Worker(scanWorker),
		pendingMap: new Map(),
	};
	channel.worker.on("message", (message) => settle(channel, message));
	channel.worker.on("error", (cause) => retire(channel, cause));
	channel.worker.on("exit", (code) => retire(channel, code));
	pool.channel = channel;
	return channel;
};

const runWorker = async (
	textList: string[],
	params: TaskParams,
): Promise<unknown> => {
	const input = ScanInput.parse({ textList, params });
	const signal = AbortSignal.any([
		AbortSignal.timeout(input.params.limit),
		...(input.params.signal === undefined ? [] : [input.params.signal]),
	]);
	if (signal.aborted) {
		throw new SecretError(SecretErrorCode.scanFailed);
	}
	const channel = channelOf();
	pool.nextId += 1;
	const id = pool.nextId;
	const reply = new Promise((resolve, reject) => {
		channel.pendingMap.set(id, { settle: resolve, fail: reject });
	});
	signal.addEventListener(
		"abort",
		() => {
			if (channel.pendingMap.has(id)) {
				retire(channel, signal.reason);
			}
		},
		{ once: true },
	);
	channel.worker.ref();
	channel.worker.postMessage({
		id,
		task: input.params.task,
		textList: input.textList,
	});
	try {
		return await reply;
	} catch (cause) {
		throw new SecretError(SecretErrorCode.scanFailed, { cause });
	}
};

export const scanSecretList = async (
	textList: string[],
	params: ScanParams,
): Promise<SecretMatch[][]> =>
	MatchListList.parse(await runWorker(textList, { ...params, task: "scan" }));

export const redactSecretList = async (
	textList: string[],
	params: ScanParams,
): Promise<string[]> =>
	TextList.parse(await runWorker(textList, { ...params, task: "redact" }));

export const scanSecret = async (
	text: string,
	params: ScanParams,
): Promise<SecretMatch[]> =>
	(await scanSecretList([z.string().parse(text)], params))[0] ?? [];

const workerScanner: OutputScanner = {
	scan: scanSecretList,
	redact: redactSecretList,
};

const isExempt = (path: string): boolean => {
	const partList = path.split(sep);
	const name = partList.at(-1) ?? "";
	return (
		partList.slice(0, -1).some((part) => exemptDirectorySet.has(part)) ||
		exemptNameMarkList.some((mark) => name.includes(mark)) ||
		name.endsWith(exemptNameEnding)
	);
};

const secretListOf = (matchList: SecretMatch[]): SecretItem[] =>
	Object.values(SecretKind)
		.map((kind) => ({
			kind,
			line: [
				...new Set(
					matchList
						.filter((match) => match.kind === kind)
						.map((match) => match.line),
				),
			]
				.toSorted((left, right) => left - right)
				.slice(0, lineLimit),
		}))
		.filter((item) => item.line.length > 0);

const textOf = async (
	handle: FileHandle,
	params: FileParams,
): Promise<string> => {
	const chunkList: Buffer[] = [];
	let size = 0;
	for await (const chunk of handle.createReadStream({
		autoClose: false,
		end: sizeLimit,
		signal: params.signal,
	})) {
		chunkList.push(chunk);
		size += chunk.length;
	}
	if (size > sizeLimit) {
		throw new SecretError(SecretErrorCode.scanFailed, {
			detail: { path: params.path },
		});
	}
	return Buffer.concat(chunkList).toString("utf8");
};

const scanFile = async (
	handle: FileHandle,
	params: FileParams,
): Promise<void> => {
	const { path, signal } = params;
	const status = await handle.stat();
	if (!status.isFile()) {
		throw new SecretError(SecretErrorCode.scanFailed, { detail: { path } });
	}
	if (isExempt(path)) {
		return;
	}
	if (status.size > sizeLimit) {
		throw new SecretError(SecretErrorCode.scanFailed, { detail: { path } });
	}
	const text = await textOf(handle, params);
	const matchList = await scanSecret(text, { limit: scanLimit, signal });
	if (matchList.length > 0) {
		throw new SecretError(SecretErrorCode.readRefused, {
			detail: { path, secret: secretListOf(matchList) },
		});
	}
};

const failedOf = (cause: unknown, path: string): SecretError =>
	cause instanceof SecretError && Object.keys(cause.detail).length > 0
		? cause
		: new SecretError(SecretErrorCode.scanFailed, {
				cause,
				detail: { path },
			});

const scanPath = async (params: FileParams): Promise<void> => {
	const handle = await open(
		params.path,
		constants.O_RDONLY | constants.O_NONBLOCK,
	);
	try {
		await scanFile(handle, params);
	} finally {
		await handle.close();
	}
};

const requireCleanFile = async (
	file: string,
	signal: AbortSignal | undefined,
): Promise<void> => {
	const path = await realpath(file);
	const deadline = AbortSignal.any([
		AbortSignal.timeout(scanLimit),
		...(signal === undefined ? [] : [signal]),
	]);
	await scanPath({ path, signal: deadline }).catch((cause: unknown) => {
		throw failedOf(cause, path);
	});
};

const requireNoSecret = async (
	input: unknown,
	context: ExtensionContext,
): Promise<void> => {
	if (context.signal?.aborted === true) {
		throw new SecretError(SecretErrorCode.scanFailed);
	}
	const file = await readPathOf(ReadPath.parse(input), context.cwd);
	if (file === undefined) {
		return;
	}
	await requireCleanFile(file, context.signal).catch((cause: unknown) => {
		throw failedOf(cause, file);
	});
};

const reasonOf = (cause: unknown): string => {
	const error =
		cause instanceof SecretError
			? cause
			: new SecretError(SecretErrorCode.scanFailed, { cause });
	const detail =
		Object.keys(error.detail).length === 0
			? ""
			: ` ${toLine(JSON.stringify(error.detail))}`;
	return `${error.code}${detail}`;
};

const guardRead = async (
	event: ToolCallEvent,
	context: ExtensionContext,
): Promise<ToolCallEventResult | undefined> => {
	if (!isToolCallEventType(readTool, event)) {
		return undefined;
	}
	try {
		await requireNoSecret(event.input.path, context);
		return undefined;
	} catch (cause) {
		return { block: true, reason: reasonOf(cause) };
	}
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" && value !== null && !Array.isArray(value);

const stringListOf = (value: unknown): string[] => {
	if (typeof value === "string") {
		return [value];
	}
	if (Array.isArray(value)) {
		return value.flatMap(stringListOf);
	}
	return isRecord(value) ? Object.values(value).flatMap(stringListOf) : [];
};

const replacedOf = (value: unknown, cursor: TextCursor): unknown => {
	if (typeof value === "string") {
		const text = cursor.textList[cursor.at] ?? value;
		cursor.at += 1;
		return text;
	}
	if (Array.isArray(value)) {
		return value.map((item) => replacedOf(item, cursor));
	}
	return isRecord(value)
		? Object.fromEntries(
				Object.entries(value).map(([key, item]) => [
					key,
					replacedOf(item, cursor),
				]),
			)
		: value;
};

const contentTextListOf = (content: ContentPart[]): string[] =>
	content.flatMap((part) => (part.type === "text" ? [part.text] : []));

const replacedContentOf = (
	content: ContentPart[],
	cursor: TextCursor,
): ContentPart[] =>
	content.map((part) =>
		part.type === "text"
			? { ...part, text: String(replacedOf(part.text, cursor)) }
			: part,
	);

const resultTextOf = (event: ToolResultEvent): ResultText => ({
	contentList: contentTextListOf(event.content),
	detailList: stringListOf(event.details),
	structuredList: stringListOf(event.structuredContent),
});

const isChanged = (before: string[], after: string[]): boolean =>
	before.some((text, position) => text !== after[position]);

const isExemptRead = async (
	event: ToolResultEvent,
	context: ExtensionContext,
): Promise<boolean> => {
	const path = ReadPath.safeParse(event.input.path);
	if (event.toolName !== readTool || !path.success) {
		return false;
	}
	const file = await readPathOf(path.data, context.cwd);
	return file === undefined
		? false
		: realpath(file).then(isExempt, () => false);
};

const redactedTextListOf = async (
	textList: string[],
	params: RedactParams,
): Promise<string[] | undefined> => {
	const limit: ScanParams = { limit: params.limit, signal: params.signal };
	const matchListList = await params.scanner.scan(textList, limit);
	if (matchListList.length !== textList.length) {
		throw new SecretError(SecretErrorCode.scanFailed);
	}
	const dirtyList = textList.filter(
		(_, position) => (matchListList[position] ?? []).length > 0,
	);
	if (dirtyList.length === 0) {
		return undefined;
	}
	const redactedList = await params.scanner.redact(dirtyList, limit);
	const leftList = await params.scanner.scan(redactedList, limit);
	if (
		redactedList.length !== dirtyList.length ||
		leftList.length !== redactedList.length ||
		leftList.some((matchList) => matchList.length > 0)
	) {
		throw new SecretError(SecretErrorCode.scanFailed);
	}
	const cursor: TextCursor = { textList: redactedList, at: 0 };
	return textList.map((text, position) =>
		(matchListList[position] ?? []).length > 0
			? String(replacedOf(text, cursor))
			: text,
	);
};

const changedResultOf = (
	event: ToolResultEvent,
	textList: string[],
): ToolResultEventResult => {
	const before = resultTextOf(event);
	const detailAt = before.contentList.length;
	const structuredAt = detailAt + before.detailList.length;
	const isContentChanged = isChanged(
		before.contentList,
		textList.slice(0, detailAt),
	);
	const isDetailChanged = isChanged(
		before.detailList,
		textList.slice(detailAt, structuredAt),
	);
	const isStructuredChanged = isChanged(
		before.structuredList,
		textList.slice(structuredAt),
	);
	const structuredContent = replacedOf(event.structuredContent, {
		textList: textList.slice(structuredAt),
		at: 0,
	}) as ToolResultEvent["structuredContent"];
	return {
		...(isContentChanged
			? {
					content: replacedContentOf(event.content, {
						textList: textList.slice(0, detailAt),
						at: 0,
					}),
				}
			: {}),
		...(isDetailChanged
			? {
					details: replacedOf(event.details, {
						textList: textList.slice(detailAt, structuredAt),
						at: 0,
					}),
				}
			: {}),
		...((isContentChanged || isStructuredChanged) &&
		event.structuredContent !== undefined
			? { structuredContent }
			: {}),
	};
};

const redactedResultOf = async (
	event: ToolResultEvent,
	context: ExtensionContext,
	params: GuardParams,
): Promise<ToolResultEventResult | undefined> => {
	if (context.signal?.aborted === true) {
		throw new SecretError(SecretErrorCode.scanFailed);
	}
	if (await isExemptRead(event, context)) {
		return undefined;
	}
	const before = resultTextOf(event);
	const textList = [
		...before.contentList,
		...before.detailList,
		...before.structuredList,
	];
	const deadline = AbortSignal.any([
		AbortSignal.timeout(scanLimit),
		...(context.signal === undefined ? [] : [context.signal]),
	]);
	const redactedList = await redactedTextListOf(textList, {
		...params,
		limit: scanLimit,
		signal: deadline,
	});
	return redactedList === undefined
		? undefined
		: changedResultOf(event, redactedList);
};

const failedResultOf = (event: ToolResultEvent): ToolResultEventResult => ({
	content: [
		{
			type: "text",
			text: reasonOf(
				new SecretError(SecretErrorCode.scanFailed, {
					detail: { tool: event.toolName },
				}),
			),
		},
	],
	details: ScanFailedDetail.parse({
		code: SecretErrorCode.scanFailed,
		detail: { tool: event.toolName },
	}),
	isError: true,
});

export const guardResult = async (
	event: ToolResultEvent,
	context: ExtensionContext,
	params: GuardParams,
): Promise<ToolResultEventResult | undefined> => {
	try {
		return await redactedResultOf(event, context, params);
	} catch {
		return failedResultOf(event);
	}
};

export const secretGuard: ExtensionFactory = (pi) => {
	pi.on("tool_call", guardRead);
	pi.on("tool_result", (event, context) =>
		guardResult(event, context, { scanner: workerScanner }),
	);
};
