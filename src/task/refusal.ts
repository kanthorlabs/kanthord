import { z } from "zod";
import type { Refusal } from "../error.ts";
import { bindingKindList } from "../project/binding.ts";

const fileSchema = z.string().min(1);

const propertySchema = z.string().optional();

const bindingSchema = z.strictObject({
	kind: z.enum(bindingKindList),
	binding: z.string(),
});

type Binding = z.infer<typeof bindingSchema>;

export const refuseFile = (
	file: string,
	property: string | undefined,
): Refusal => {
	const checkedFile = z.parse(fileSchema, file);
	const checkedProperty = z.parse(propertySchema, property);
	if (checkedProperty === undefined) {
		return {
			failure: {
				code: "error.task.record.unreadable",
				message: "The file cannot be read.",
				detail: { file: checkedFile },
			},
		};
	}
	return {
		failure: {
			code: "error.task.record.invalid",
			message: "The record is invalid.",
			detail: { file: checkedFile, property: checkedProperty },
		},
	};
};

export const refuseBinding = (file: string, unknown: Binding): Refusal => {
	const checkedFile = z.parse(fileSchema, file);
	const checkedUnknown = z.parse(bindingSchema, unknown);
	return {
		failure: {
			code: "error.task.binding.unknown",
			message: "The project has no binding with this name.",
			detail: { file: checkedFile, ...checkedUnknown },
		},
	};
};
