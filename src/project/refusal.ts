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

export const refuseImmutable = (file: string, property: string): Refusal => {
	const checkedFile = z.parse(fileSchema, file);
	const checkedProperty = z.parse(fileSchema, property);
	return {
		failure: {
			code: "error.project.field.immutable",
			message: "The property never changes.",
			detail: { file: checkedFile, property: checkedProperty },
		},
	};
};

export const refuseLocked = (file: string): Refusal => {
	const checkedFile = z.parse(fileSchema, file);
	return {
		failure: {
			code: "error.store.project.locked",
			message: "The file is locked.",
			detail: { file: checkedFile },
		},
	};
};

export const refuseConflict = (file: string): Refusal => {
	const checkedFile = z.parse(fileSchema, file);
	return {
		failure: {
			code: "error.store.project.conflict",
			message: "Other commands changed the file each time.",
			detail: { file: checkedFile },
		},
	};
};
