import { z } from "zod";
import { renderFrontmatter } from "../frontmatter.ts";
import { keySchema } from "../key.ts";
import {
	taskIdSchema,
	stateSchema as taskStateSchema,
} from "../task/record.ts";

const isLine = (text: string) =>
	text !== "" && !text.includes("\n") && !text.includes("\r");

export const noteSchema = z.string().refine(isLine);

export const executionIdSchema = taskStateSchema.shape.execution_id.unwrap();

const recordSchema = z.strictObject({
	id: executionIdSchema,
	task_id: taskIdSchema,
	worker_id: keySchema.nullable(),
});

const errorSchema = z.strictObject({
	code: z.literal("error.execution.block.requested"),
	message: z.string().refine(isLine),
	detail: z.strictObject({ note: noteSchema }),
});

const stateSchema = z.strictObject({
	outcome: z.null(),
	error: errorSchema,
	evidence: z.strictObject({}),
	updated_at: z.number(),
});

export type ExecutionRecord = z.infer<typeof recordSchema>;
export type ExecutionState = z.infer<typeof stateSchema>;

export const renderRecord = (record: ExecutionRecord) => {
	const checkedRecord = z.parse(recordSchema, record);
	return renderFrontmatter(checkedRecord);
};

export const renderState = (state: ExecutionState) => {
	const checkedState = z.parse(stateSchema, state);
	return `${JSON.stringify(checkedState, null, 2)}\n`;
};
