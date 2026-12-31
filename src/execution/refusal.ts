import { z } from "zod";
import type { Refusal } from "../error.ts";
import { executionIdSchema } from "./record.ts";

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
				code: "error.execution.record.unreadable",
				message: "The file cannot be read.",
				detail: { file: checkedFile },
			},
		};
	}
	return {
		failure: {
			code: "error.execution.record.invalid",
			message: "The record is invalid.",
			detail: { file: checkedFile, property: checkedProperty },
		},
	};
};

export const refuseUnknown = (execution: string): Refusal => {
	const checkedExecution = z.parse(executionIdSchema, execution);
	return {
		failure: {
			code: "error.store.execution.unknown",
			message: "The task has no such execution.",
			detail: { execution: checkedExecution },
		},
	};
};
