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

const isObject = (value: unknown): value is object =>
	typeof value === "object" && value !== null;

const ScanParams = z.object({
	limit: z.number(),
	signal: z.instanceof(AbortSignal).optional(),
	pool: z.custom<ScanPool>(isObject).optional(),
});
export type ScanParams = z.infer<typeof ScanParams>;

export interface OutputScanner {
	scan: (textList: string[], params: ScanParams) => Promise<SecretMatch[][]>;
	redact: (textList: string[], params: ScanParams) => Promise<string[]>;
}

const GuardParams = z.object({
	scanner: z.custom<OutputScanner>(
		(value) =>
			isObject(value) &&
			"scan" in value &&
			typeof value.scan === "function" &&
			"redact" in value &&
			typeof value.redact === "function",
	),
});
export type GuardParams = z.infer<typeof GuardParams>;

const ToolResult = z.custom<ToolResultEvent>(isObject);
const Context = z.custom<ExtensionContext>(isObject);
const ExtensionApi = z.custom<Parameters<ExtensionFactory>[0]>(
	(value) => isObject(value) && "on" in value && typeof value.on === "function",
);

interface RedactParams extends GuardParams, ScanParams {}

type ScanTask = "scan" | "redact";

interface TaskParams extends ScanParams {
	task: ScanTask;
}

interface Job {
	pool: ScanPool;
	id: number;
	task: ScanTask;
	textList: string[];
	limit: number;
	startUsage: Promise<NodeJS.CpuUsage | undefined>;
	settle: (value: unknown) => void;
	fail: (cause: unknown) => void;
}

export interface ScanPool {
	url: URL;
	worker: Worker | undefined;
	running: Job | undefined;
	timer: NodeJS.Timeout | undefined;
	queue: Job[];
	nextId: number;
}

interface Bound {
	pool: ScanPool;
	worker: Worker;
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
	readSignal: AbortSignal;
}

interface SecretItem {
	kind: SecretKind;
	line: number[];
}

const scanLimit = 10_000;
const cpuStep = 50;
const microsecondPerMillisecond = 1000;
const sizeLimit = 32 * 1024 * 1024;
const lineLimit = 5;
const readTool = "read";
const scanWorker = new URL("./secret-scan.ts", import.meta.url);

export const scanPoolOf = (url: URL): ScanPool => ({
	url: z.parse(z.instanceof(URL), url),
	worker: undefined,
	running: undefined,
	timer: undefined,
	queue: [],
	nextId: 0,
});

const workerPool = scanPoolOf(scanWorker);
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

const release = (pool: ScanPool): Job | undefined => {
	const job = pool.running;
	clearInterval(pool.timer);
	pool.running = undefined;
	pool.timer = undefined;
	return job;
};

const fault = (bound: Bound, cause: unknown): void => {
	const { pool, worker } = bound;
	if (pool.worker !== worker) {
		return;
	}
	pool.worker = undefined;
	void worker.terminate();
	release(pool)?.fail(cause);
	dispatch(pool);
};

const cancel = (job: Job, cause: unknown): void => {
	const { pool } = job;
	if (pool.running === job && pool.worker !== undefined) {
		fault({ pool, worker: pool.worker }, cause);
		return;
	}
	const at = pool.queue.indexOf(job);
	if (at === -1) {
		return;
	}
	pool.queue.splice(at, 1);
	job.fail(cause);
};

const receive = (bound: Bound, message: unknown): void => {
	const { pool, worker } = bound;
	const reply = Reply.safeParse(message);
	const job = pool.running;
	if (
		pool.worker === worker &&
		reply.success &&
		job !== undefined &&
		reply.data.id === job.id
	) {
		release(pool);
		job.settle(reply.data.result);
		dispatch(pool);
		return;
	}
	fault(bound, reply.error);
};

const workerOf = (pool: ScanPool): Worker => {
	if (pool.worker !== undefined) {
		return pool.worker;
	}
	const worker = new Worker(pool.url);
	const bound: Bound = { pool, worker };
	worker.on("message", (message) => receive(bound, message));
	worker.on("error", (cause) => fault(bound, cause));
	worker.on("exit", (code) => fault(bound, code));
	pool.worker = worker;
	return worker;
};

const usedTimeOf = (usage: NodeJS.CpuUsage): number =>
	(usage.user + usage.system) / microsecondPerMillisecond;

const checkCpu = async (job: Job, worker: Worker): Promise<void> => {
	const startUsage = await job.startUsage;
	const usage = await worker.cpuUsage(startUsage).catch(() => undefined);
	if (
		job.pool.running !== job ||
		usage === undefined ||
		usedTimeOf(usage) <= job.limit
	) {
		return;
	}
	cancel(job, new SecretError(SecretErrorCode.scanFailed));
};

const dispatch = (pool: ScanPool): void => {
	if (pool.running !== undefined) {
		return;
	}
	const job = pool.queue.shift();
	if (job === undefined) {
		pool.worker?.unref();
		return;
	}
	const worker = workerOf(pool);
	pool.running = job;
	job.startUsage = worker.cpuUsage().catch(() => undefined);
	pool.timer = setInterval(
		() => void checkCpu(job, worker),
		Math.min(cpuStep, job.limit),
	);
	worker.ref();
	worker.postMessage({ id: job.id, task: job.task, textList: job.textList });
};

const runWorker = async (
	textList: string[],
	params: TaskParams,
): Promise<unknown> => {
	const pool = params.pool ?? workerPool;
	const input = ScanInput.parse({
		textList,
		params: { task: params.task, limit: params.limit, signal: params.signal },
	});
	const signal = input.params.signal ?? new AbortController().signal;
	if (signal.aborted) {
		throw new SecretError(SecretErrorCode.scanFailed);
	}
	pool.nextId += 1;
	const done = new AbortController();
	const reply = new Promise((settle, fail) => {
		const job: Job = {
			pool,
			id: pool.nextId,
			task: input.params.task,
			textList: input.textList,
			limit: input.params.limit,
			startUsage: Promise.resolve(undefined),
			settle,
			fail,
		};
		signal.addEventListener("abort", () => cancel(job, signal.reason), {
			once: true,
			signal: done.signal,
		});
		pool.queue.push(job);
	});
	dispatch(pool);
	try {
		return await reply;
	} catch (cause) {
		throw new SecretError(SecretErrorCode.scanFailed, { cause });
	} finally {
		done.abort();
	}
};

export const scanSecretList = async (
	textList: string[],
	params: ScanParams,
): Promise<SecretMatch[][]> => {
	const input = z.parse(TextList, textList);
	z.parse(ScanParams, params);
	return MatchListList.parse(
		await runWorker(input, { ...params, task: "scan" }),
	);
};

export const redactSecretList = async (
	textList: string[],
	params: ScanParams,
): Promise<string[]> => {
	const input = z.parse(TextList, textList);
	z.parse(ScanParams, params);
	return TextList.parse(await runWorker(input, { ...params, task: "redact" }));
};

export const scanSecret = async (
	text: string,
	params: ScanParams,
): Promise<SecretMatch[]> => {
	const input = z.parse(z.string(), text);
	z.parse(ScanParams, params);
	return (await scanSecretList([input], params))[0] ?? [];
};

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
		signal: params.readSignal,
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
	const readSignal = AbortSignal.any([
		AbortSignal.timeout(scanLimit),
		...(signal === undefined ? [] : [signal]),
	]);
	await scanPath({ path, signal, readSignal }).catch((cause: unknown) => {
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

const dirtyFlagListOf = async (
	textList: string[],
	params: RedactParams,
): Promise<boolean[]> => {
	const matchListList = await params.scanner.scan(textList, {
		limit: params.limit,
		signal: params.signal,
	});
	if (matchListList.length !== textList.length) {
		throw new SecretError(SecretErrorCode.scanFailed);
	}
	return matchListList.map((matchList) => matchList.length > 0);
};

const redactedTextListOf = async (
	textList: string[],
	params: RedactParams,
): Promise<string[] | undefined> => {
	const dirtyFlagList = await dirtyFlagListOf(textList, params);
	const dirtyList = textList.filter((_, position) => dirtyFlagList[position]);
	if (dirtyList.length === 0) {
		return undefined;
	}
	const redactedList = await params.scanner.redact(dirtyList, {
		limit: params.limit,
		signal: params.signal,
	});
	const leftFlagList = await dirtyFlagListOf(redactedList, params);
	if (
		redactedList.length !== dirtyList.length ||
		leftFlagList.some((isDirty) => isDirty)
	) {
		throw new SecretError(SecretErrorCode.scanFailed);
	}
	const cursor: TextCursor = { textList: redactedList, at: 0 };
	return textList.map((text, position) =>
		dirtyFlagList[position] === true ? String(replacedOf(text, cursor)) : text,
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
	const redactedList = await redactedTextListOf(textList, {
		...params,
		limit: scanLimit,
		signal: context.signal,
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
		return await redactedResultOf(
			z.parse(ToolResult, event),
			z.parse(Context, context),
			z.parse(GuardParams, params),
		);
	} catch {
		return failedResultOf(event);
	}
};

export const secretGuard: ExtensionFactory = (api) => {
	const pi = z.parse(ExtensionApi, api);
	pi.on("tool_call", guardRead);
	pi.on("tool_result", (event, context) =>
		guardResult(event, context, { scanner: workerScanner }),
	);
};
