import { z } from "zod";
import type { Refusal } from "../error.ts";
import { keySchema } from "../key.ts";
import { bindingKindList } from "./binding.ts";

const fileSchema = z.string().min(1);

const propertySchema = z.string().optional();

const namedSchema = z.strictObject({
	kind: z.enum(bindingKindList),
	binding: keySchema,
});

type Named = z.infer<typeof namedSchema>;

const nameListSchema = z.array(keySchema).min(1);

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

export const refuseUnknownBinding = (named: Named): Refusal => {
	const checkedNamed = z.parse(namedSchema, named);
	return {
		failure: {
			code: "error.project.binding.unknown",
			message: "The project has no binding with this name.",
			detail: { ...checkedNamed },
		},
	};
};

export const refuseUsed = (named: Named, nameList: string[]): Refusal => {
	const checkedNamed = z.parse(namedSchema, named);
	const checkedList = z.parse(nameListSchema, nameList);
	return {
		failure: {
			code: "error.project.binding.in_use",
			message: "Unfinished tasks use the binding.",
			detail: { ...checkedNamed, tasks: checkedList },
		},
	};
};
