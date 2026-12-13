import {
	ErrorDetail,
	type KanthordError,
} from "@kanthord/contracts/src/error.ts";
import { Text } from "@kanthord/contracts/src/text.ts";
import {
	AgentError,
	ContainerError,
	ErrorCode,
	isErrorCode,
} from "@kanthord/contracts/src/v1/agent.ts";
import { z } from "zod";

type Issue = z.core.$ZodIssue;

const containerScope = "error.container.";
const detailKey = "detail";

export const errorOf = (text: string, value: ErrorDetail): KanthordError => {
	const code = z.parse(Text, text);
	const detail = z.parse(ErrorDetail, value);
	return code.startsWith(containerScope)
		? new ContainerError(code, { detail })
		: new AgentError(code, { detail });
};

const isDetail = (value: unknown): value is ErrorDetail =>
	typeof value === "object" && value !== null && !Array.isArray(value);

const detailOfIssue = (issue: Issue): ErrorDetail => {
	const detail = "params" in issue ? issue.params?.[detailKey] : undefined;
	return isDetail(detail) ? detail : { option: String(issue.path[0] ?? "") };
};

const ParseResult = z.custom<z.ZodSafeParseResult<unknown>>(
	(value) => typeof value === "object" && value !== null && "success" in value,
);

export const dataOf = <Value>(result: z.ZodSafeParseResult<Value>): Value => {
	z.parse(ParseResult, result);
	if (result.success) {
		return result.data;
	}
	const issue = result.error.issues.find((item) => isErrorCode(item.message));
	if (issue === undefined) {
		throw result.error;
	}
	throw errorOf(issue.message, detailOfIssue(issue));
};

export const checkedOf = <Schema extends z.ZodType>(
	schema: Schema,
	value: unknown,
): z.output<Schema> => {
	z.parse(z.instanceof(z.ZodType), schema);
	return dataOf(z.safeParse(schema, value));
};

const detailOfText = (text: string): ErrorDetail => {
	try {
		const value: unknown = JSON.parse(text);
		return isDetail(value) ? value : {};
	} catch {
		return {};
	}
};

export const errorOfLine = (text: string): KanthordError => {
	const line = z.parse(Text, text);
	const space = line.indexOf(" ");
	const code = space === -1 ? line : line.slice(0, space);
	if (!isErrorCode(code)) {
		return new AgentError(ErrorCode.promptFailed, {
			detail: { message: line },
		});
	}
	return errorOf(code, space === -1 ? {} : detailOfText(line.slice(space + 1)));
};

export const isUsageError = (error: unknown): boolean =>
	z.parse(z.unknown(), error) instanceof z.ZodError;
