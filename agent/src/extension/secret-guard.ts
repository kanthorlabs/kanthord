import { once } from "node:events";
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
} from "@earendil-works/pi-coding-agent";
import { toLine } from "@kanthord/contracts/src/text.ts";
import {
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
	text: z.string(),
	params: z.strictObject({
		limit: z.int().positive(),
		signal: z.instanceof(AbortSignal).optional(),
	}),
});

const ReadPath = z.string().min(1);

const MatchList = z.array(SecretMatch);

export const scanSecret = async (
	text: string,
	params: ScanParams,
): Promise<SecretMatch[]> => {
	const input = ScanInput.parse({ text, params });
	const signalList = [
		AbortSignal.timeout(input.params.limit),
		...(input.params.signal === undefined ? [] : [input.params.signal]),
	];
	const worker = new Worker(scanWorker, { workerData: input.text });
	try {
		const [message] = await once(worker, "message", {
			signal: AbortSignal.any(signalList),
		});
		return MatchList.parse(message);
	} catch (cause) {
		throw new SecretError(SecretErrorCode.scanFailed, { cause });
	} finally {
		await worker.terminate();
	}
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

export const secretGuard: ExtensionFactory = (pi) => {
	pi.on("tool_call", guardRead);
};
