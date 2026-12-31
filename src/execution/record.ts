import { z } from "zod";
import { renderFrontmatter, splitFrontmatter } from "../frontmatter.ts";
import { readJsonObject } from "../json.ts";
import { keySchema } from "../key.ts";
import { readProperty } from "../property.ts";
import {
	taskIdSchema,
	stateSchema as taskStateSchema,
} from "../task/record.ts";

const textSchema = z.string();

const regressionPrefix = "regression.";

const isLine = (text: string) =>
	text !== "" && !text.includes("\n") && !text.includes("\r");

const isEvidenceKey = (text: string) => {
	const key = text.startsWith(regressionPrefix)
		? text.slice(regressionPrefix.length)
		: text;
	return keySchema.safeParse(key).success;
};

export const noteSchema = z.string().refine(isLine);

export const executionIdSchema = taskStateSchema.shape.execution_id.unwrap();

const recordSchema = z.strictObject({
	id: executionIdSchema,
	task_id: taskIdSchema,
	worker_id: keySchema.nullable(),
});

const commitSchema = z.string().nullable();

const outcomeSchema = z.discriminatedUnion("kind", [
	z.strictObject({
		kind: z.literal("pr"),
		uri: z.string(),
		commit: commitSchema,
	}),
	z.strictObject({
		kind: z.literal("branch"),
		uri: z.string(),
		ref: z.string(),
		commit: commitSchema,
	}),
]);

const errorSchema = z.strictObject({
	code: z.string(),
	message: z.string(),
	detail: z.record(z.string(), z.unknown()),
});

const resultSchema = z.strictObject({
	exit_code: z.number(),
	output: z.string(),
});

const stateSchema = z.strictObject({
	outcome: outcomeSchema.nullable(),
	error: errorSchema.nullable(),
	evidence: z.record(z.string().refine(isEvidenceKey), resultSchema),
	updated_at: z.number(),
});

export type ExecutionRecord = z.infer<typeof recordSchema>;
export type ExecutionState = z.infer<typeof stateSchema>;

type Accepted = { record: ExecutionRecord };

type Stated = { state: ExecutionState };

type Rejected = { property: string | undefined };

export const readRecord = (text: string): Accepted | Rejected => {
	const checkedText = z.parse(textSchema, text);
	const split = splitFrontmatter(checkedText);
	if (split === undefined || split.below.trim() !== "") {
		return { property: undefined };
	}
	const parsed = recordSchema.safeParse(split.value);
	if (!parsed.success) return { property: readProperty(parsed.error) };
	return { record: parsed.data };
};

export const readState = (text: string): Stated | Rejected => {
	const checkedText = z.parse(textSchema, text);
	const value = readJsonObject(checkedText);
	if (value === undefined) return { property: undefined };
	const parsed = stateSchema.safeParse(value);
	if (!parsed.success) return { property: readProperty(parsed.error) };
	return { state: parsed.data };
};

export const renderRecord = (record: ExecutionRecord) => {
	const checkedRecord = z.parse(recordSchema, record);
	return renderFrontmatter(checkedRecord);
};

export const renderState = (state: ExecutionState) => {
	const checkedState = z.parse(stateSchema, state);
	return `${JSON.stringify(checkedState, null, 2)}\n`;
};
