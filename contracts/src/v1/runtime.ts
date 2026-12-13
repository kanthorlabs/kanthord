import { parseDocument } from "yaml";
import { z } from "zod";
import { throwAny } from "../error.ts";
import { Text } from "../text.ts";
import { RecordFormatError } from "./error.ts";
import { contractVersion, errorListOfRow } from "./record.ts";
import { type TaskRuntime, taskRuntimeDefinition } from "./task.ts";

const scope = `error.${taskRuntimeDefinition.entity}`;
const byteOrderMark = "\uFEFF";
const duplicatedKeyCode = "DUPLICATE_KEY";
const indentation = "\t";

const isMap = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" && value !== null && !Array.isArray(value);

const parseJson = (text: string): unknown => {
	try {
		return JSON.parse(text);
	} catch (cause) {
		throw new RecordFormatError(`${scope}.runtime.malformed`, {
			cause,
			detail: { reason: cause instanceof Error ? cause.message : "" },
		});
	}
};

const hasDuplicatedKey = (text: string): boolean =>
	parseDocument(text).errors.some((error) => error.code === duplicatedKeyCode);

export const readRuntime = (file: string): TaskRuntime => {
	const content = z.safeParse(Text, file);
	if (!content.success) {
		throw new RecordFormatError(`${scope}.runtime.malformed`, {
			detail: { reason: "The runtime file is not a text" },
		});
	}
	const text = content.data.startsWith(byteOrderMark)
		? content.data.slice(byteOrderMark.length)
		: content.data;
	const value = parseJson(text);
	if (!isMap(value)) {
		throw new RecordFormatError(`${scope}.runtime.malformed`, {
			detail: { reason: "The runtime file is not a map" },
		});
	}
	if (hasDuplicatedKey(text)) {
		throw new RecordFormatError(`${scope}.runtime.malformed`, {
			detail: { reason: "Map keys must be unique" },
		});
	}
	const { version, ...candidate } = value;
	const errorList = errorListOfRow(taskRuntimeDefinition, {
		candidate,
		missingList: [],
	});
	if (version !== contractVersion) {
		errorList.unshift(
			new RecordFormatError(`${scope}.version.unsupported`, {
				detail: { version },
			}),
		);
	}
	throwAny(errorList, `${scope}.runtime.invalid`);
	return taskRuntimeDefinition.schema.parse(candidate);
};

export const writeRuntime = (runtime: TaskRuntime): string => {
	const parsed = z.safeParse(taskRuntimeDefinition.schema, runtime);
	throwAny(
		parsed.success
			? []
			: errorListOfRow(taskRuntimeDefinition, {
					candidate: runtime,
					missingList: [],
				}),
		`${scope}.runtime.invalid`,
	);
	const columnByName = {
		version: contractVersion,
		...taskRuntimeDefinition.schema.parse(runtime),
	};
	return `${JSON.stringify(columnByName, null, indentation)}\n`;
};
