import { z } from "zod";
import { hasControlCharacter, isSingleLine, Text } from "../text.ts";

export type ReasonOf = (text: string) => string | undefined;

const StringSchema = z.instanceof(z.ZodString);
const Reason = Text.optional();

export const reasonIssueListOf = (
	text: string,
	reason: string | undefined,
): z.core.$ZodRawIssue[] => {
	const input = z.parse(Text, text);
	const message = z.parse(Reason, reason);
	return message === undefined ? [] : [{ code: "custom", message, input }];
};

export const trimmed = (): z.ZodString => z.string().trim();

const lineReasonOf: ReasonOf = (text) => {
	if (!isSingleLine(text)) {
		return "not_single_line";
	}
	return hasControlCharacter(text) ? "control_character" : undefined;
};

export const asLine = (schema: z.ZodString) =>
	z.parse(StringSchema, schema).check((context) => {
		context.issues.push(
			...reasonIssueListOf(context.value, lineReasonOf(context.value)),
		);
	});
