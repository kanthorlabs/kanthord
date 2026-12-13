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

export const ErrorDetail = z.record(z.string(), z.unknown());
export type ErrorDetail = z.infer<typeof ErrorDetail>;

const ErrorParams = z.object({
	detail: ErrorDetail.optional(),
	cause: z.unknown().optional(),
});
export type ErrorParams = z.infer<typeof ErrorParams>;

export class KanthordError extends Error {
	readonly code: string;
	detail: ErrorDetail;

	constructor(code: string, params: ErrorParams = {}) {
		z.parse(ErrorParams, params);
		super(z.parse(Code, code), { cause: params.cause });
		this.name = new.target.name;
		this.code = code;
		this.detail = params.detail ?? {};
	}
}

export const errorListOf = (error: unknown): KanthordError[] => {
	z.parse(z.unknown(), error);
	if (error instanceof KanthordError) {
		return [error];
	}
	if (error instanceof AggregateError) {
		return error.errors.flatMap(errorListOf);
	}
	throw error;
};

const ErrorList = z.array(z.instanceof(KanthordError));

export const throwAny = (errorList: KanthordError[], code: string): void => {
	z.parse(ErrorList, errorList);
	const message = z.parse(Code, code);
	if (errorList.length > 0) {
		throw new AggregateError(errorList, message);
	}
};
