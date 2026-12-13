import { z } from "zod";
import { functionOf } from "../method.ts";
import { hasControlCharacter, isSingleLine } from "../text.ts";

export type ReasonOf = (text: string) => string | undefined;

const StringSchema = z.instanceof(z.ZodString);
const ReasonOf = functionOf<ReasonOf>();

export const withReason = (schema: z.ZodString, reasonOf: ReasonOf) => {
	const base = z.parse(StringSchema, schema);
	const reasonFor = z.parse(ReasonOf, reasonOf);
	return base.check((context) => {
		const reason = reasonFor(context.value);
		if (reason === undefined) {
			return;
		}
		context.issues.push({
			code: "custom",
			message: reason,
			input: context.value,
		});
	});
};

export const trimmed = (): z.ZodString => z.string().trim();

const lineReasonOf: ReasonOf = (text) => {
	if (!isSingleLine(text)) {
		return "not_single_line";
	}
	return hasControlCharacter(text) ? "control_character" : undefined;
};

export const asLine = (schema: z.ZodString) =>
	withReason(z.parse(StringSchema, schema), lineReasonOf);
