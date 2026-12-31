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

const keySchema = z.string();

const lineSchema = z.int().min(1);

const idSchema = z.string().min(1);

const nameListSchema = z.array(keySchema).min(1);

const deniedSchema = z.strictObject({
	command: z.string().min(1),
	status: z.string().min(1),
});

type Denied = z.infer<typeof deniedSchema>;

export const refuseStatus = (task: string, denied: Denied): Refusal => {
	const checkedTask = z.parse(idSchema, task);
	const checkedDenied = z.parse(deniedSchema, denied);
	return {
		failure: {
			code: "error.task.status.not_allowed",
			message: "The status of the task does not allow the command.",
			detail: { task: checkedTask, ...checkedDenied },
		},
	};
};

export const refuseInUse = (task: string, nameList: string[]): Refusal => {
	const checkedTask = z.parse(idSchema, task);
	const checkedList = z.parse(nameListSchema, nameList);
	return {
		failure: {
			code: "error.task.record.in_use",
			message: "Other tasks depend on the task.",
			detail: { task: checkedTask, dependents: checkedList },
		},
	};
};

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

export const refuseTaken = (file: string, name: string): Refusal => {
	const checkedFile = z.parse(fileSchema, file);
	const checkedName = z.parse(keySchema, name);
	return {
		failure: {
			code: "error.task.name.taken",
			message: "Another task has this name.",
			detail: { file: checkedFile, name: checkedName },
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

export const refuseComment = (file: string, line: number): Refusal => {
	const checkedFile = z.parse(fileSchema, file);
	const checkedLine = z.parse(lineSchema, line);
	return {
		failure: {
			code: "error.task.comment.inline",
			message: "A comment does not stand on a line of its own.",
			detail: { file: checkedFile, line: checkedLine },
		},
	};
};

export const refuseUnmatched = (file: string, key: string): Refusal => {
	const checkedFile = z.parse(fileSchema, file);
	const checkedKey = z.parse(keySchema, key);
	return {
		failure: {
			code: "error.task.criterion.unmatched",
			message: "A Criterion and a command do not match.",
			detail: { file: checkedFile, key: checkedKey },
		},
	};
};

export const refuseImmutable = (file: string, property: string): Refusal => {
	const checkedFile = z.parse(fileSchema, file);
	const checkedProperty = z.parse(keySchema, property);
	return {
		failure: {
			code: "error.task.field.immutable",
			message: "A task keeps this property. It cannot change.",
			detail: { file: checkedFile, property: checkedProperty },
		},
	};
};

export const refuseLocked = (file: string): Refusal => {
	const checkedFile = z.parse(fileSchema, file);
	return {
		failure: {
			code: "error.store.task.locked",
			message: "The file is locked.",
			detail: { file: checkedFile },
		},
	};
};

export const refuseConflict = (file: string): Refusal => {
	const checkedFile = z.parse(fileSchema, file);
	return {
		failure: {
			code: "error.store.task.conflict",
			message: "Other commands changed the file each time.",
			detail: { file: checkedFile },
		},
	};
};
