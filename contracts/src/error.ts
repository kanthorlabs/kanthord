import { z } from "zod";

const Code = z.string().regex(/^error(\.[a-z][a-z0-9_]*){2,}$/);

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
