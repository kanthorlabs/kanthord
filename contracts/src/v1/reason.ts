import type { z } from "zod";
import { hasControlCharacter, isSingleLine, isTrimmed } from "../text.ts";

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

const lineReasonOf: ReasonOf = (text) => {
	if (!isSingleLine(text)) {
		return "not_single_line";
	}
	if (hasControlCharacter(text)) {
		return "control_character";
	}
	return isTrimmed(text) ? undefined : "surrounding_whitespace";
};

export const asLine = (schema: z.ZodString) => withReason(schema, lineReasonOf);
