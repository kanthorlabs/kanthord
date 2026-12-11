import type {
	ErrorDetail,
	KanthordError,
} from "@kanthord/contracts/src/error.ts";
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

export const errorOf = (code: string, detail: ErrorDetail): KanthordError =>
	code.startsWith(containerScope)
		? new ContainerError(code, { detail })
		: new AgentError(code, { detail });

const isDetail = (value: unknown): value is ErrorDetail =>
	typeof value === "object" && value !== null && !Array.isArray(value);

const detailOfIssue = (issue: Issue): ErrorDetail => {
	const detail = "params" in issue ? issue.params?.[detailKey] : undefined;
	return isDetail(detail) ? detail : { option: String(issue.path[0] ?? "") };
};

export const checkedOf = <Schema extends z.ZodType>(
	schema: Schema,
	value: unknown,
): z.output<Schema> => {
	const result = schema.safeParse(value);
	if (result.success) {
		return result.data;
	}
	const issue = result.error.issues.find((item) => isErrorCode(item.message));
	if (issue === undefined) {
		throw result.error;
	}
	throw errorOf(issue.message, detailOfIssue(issue));
};

const detailOfText = (text: string): ErrorDetail => {
	try {
		const value: unknown = JSON.parse(text);
		return isDetail(value) ? value : {};
	} catch {
		return {};
	}
};

export const errorOfLine = (line: string): KanthordError => {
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
	error instanceof z.ZodError;
