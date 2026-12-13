import { readFile } from "node:fs/promises";
import { Text } from "@kanthord/contracts/src/text.ts";
import {
	ClientError,
	ClientErrorCode,
	issuePathOf,
	parseJsonText,
} from "@kanthord/contracts/src/v1/client.ts";
import { z } from "zod";

interface SystemError {
	code: string;
}

const goneReason = "ENOENT";

export const isSystemError = (error: unknown): error is SystemError => {
	const input = z.parse(z.unknown(), error);
	return (
		input instanceof Error && "code" in input && typeof input.code === "string"
	);
};

export const reasonOf = (error: unknown): string => {
	const input = z.parse(z.unknown(), error);
	return isSystemError(input) ? input.code : "";
};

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

export const requireFileGone = (file: string, cause: unknown): undefined =>
	requireGone(z.parse(Text, file), z.parse(z.unknown(), cause));

export const readDirectoryText = (path: string): Promise<string | undefined> =>
	textOf(z.parse(Text, path));

export const readDirectoryFile = async <Value>(
	path: string,
	schema: z.ZodType<Value>,
): Promise<Value | undefined> => {
	const file = z.parse(Text, path);
	z.parse(z.instanceof(z.ZodType), schema);
	const text = await textOf(file);
	if (text === undefined) {
		return undefined;
	}
	const value = parseJsonText(text, {
		file,
		code: ClientErrorCode.directoryInvalid,
	});
	const parsed = z.safeParse(schema, value);
	if (!parsed.success) {
		throw new ClientError(ClientErrorCode.directoryInvalid, {
			detail: { file, path: issuePathOf(parsed.error.issues[0]).map(String) },
		});
	}
	return parsed.data;
};
