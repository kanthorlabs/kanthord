import { readFile } from "node:fs/promises";
import {
	ClientError,
	ClientErrorCode,
	issuePathOf,
	parseJsonText,
} from "@kanthord/contracts/src/v1/client.ts";
import type { z } from "zod";

interface SystemError {
	code: string;
}

const goneReason = "ENOENT";

export const isSystemError = (error: unknown): error is SystemError =>
	error instanceof Error && "code" in error && typeof error.code === "string";

export const reasonOf = (error: unknown): string =>
	isSystemError(error) ? error.code : "";

const requireGone = (file: string, cause: unknown): undefined => {
	const reason = reasonOf(cause);
	if (reason === goneReason) {
		return undefined;
	}
	throw new ClientError(ClientErrorCode.directoryInvalid, {
		cause,
		detail: { file, reason },
	});
};

const textOf = async (file: string): Promise<string | undefined> => {
	try {
		return await readFile(file, "utf8");
	} catch (cause) {
		return requireGone(file, cause);
	}
};

export const readDirectoryFile = async <Value>(
	file: string,
	schema: z.ZodType<Value>,
): Promise<Value | undefined> => {
	const text = await textOf(file);
	if (text === undefined) {
		return undefined;
	}
	const value = parseJsonText(text, {
		file,
		code: ClientErrorCode.directoryInvalid,
	});
	const parsed = schema.safeParse(value);
	if (!parsed.success) {
		throw new ClientError(ClientErrorCode.directoryInvalid, {
			detail: { file, path: issuePathOf(parsed.error.issues[0]).map(String) },
		});
	}
	return parsed.data;
};
