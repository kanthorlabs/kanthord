import { z } from "zod";
import type { Refusal } from "../error.ts";

const fileSchema = z.string().min(1);

const propertySchema = z.string().optional();

export const refuseFile = (
	file: string,
	property: string | undefined,
): Refusal => {
	const checkedFile = z.parse(fileSchema, file);
	const checkedProperty = z.parse(propertySchema, property);
	if (checkedProperty === undefined) {
		return {
			failure: {
				code: "error.project.record.unreadable",
				message: "The file cannot be read.",
				detail: { file: checkedFile },
			},
		};
	}
	return {
		failure: {
			code: "error.project.record.invalid",
			message: "The record is invalid.",
			detail: { file: checkedFile, property: checkedProperty },
		},
	};
};
