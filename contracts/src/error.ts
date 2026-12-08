import { z } from "zod";
import { isSnakeCase } from "./text.ts";

const codePartCount = 3;

const isCode = (text: string): boolean => {
	const [root, ...partList] = text.split(".");
	return (
		root === "error" &&
		partList.length === codePartCount &&
		partList.every(isSnakeCase)
	);
};

const Code = z.string().refine(isCode);

export type ErrorDetail = Record<string, unknown>;

export interface ErrorParams {
	detail?: ErrorDetail;
	cause?: unknown;
}

export class KanthordError extends Error {
	readonly code: string;
	detail: ErrorDetail;

	constructor(code: string, params: ErrorParams = {}) {
		super(Code.parse(code), { cause: params.cause });
		this.name = new.target.name;
		this.code = code;
		this.detail = params.detail ?? {};
	}
}

export const errorListOf = (error: unknown): KanthordError[] => {
	if (error instanceof KanthordError) {
		return [error];
	}
	if (error instanceof AggregateError) {
		return error.errors.flatMap(errorListOf);
	}
	throw error;
};

export const throwAny = (errorList: KanthordError[], code: string): void => {
	if (errorList.length > 0) {
		throw new AggregateError(errorList, Code.parse(code));
	}
};
