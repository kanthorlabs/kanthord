import { z } from "zod";
import { hasControlCharacter, isSingleLine } from "../text.ts";

export type ReasonOf = (text: string) => string | undefined;

export const withReason = (schema: z.ZodString, reasonOf: ReasonOf) =>
	schema.check((context) => {
		const reason = reasonOf(context.value);
		if (reason === undefined) {
			return;
		}
		context.issues.push({
			code: "custom",
			message: reason,
			input: context.value,
		});
	});

export const trimmed = (): z.ZodString => z.string().trim();

const lineReasonOf: ReasonOf = (text) => {
	if (!isSingleLine(text)) {
		return "not_single_line";
	}
	return hasControlCharacter(text) ? "control_character" : undefined;
};

export const asLine = (schema: z.ZodString) => withReason(schema, lineReasonOf);
