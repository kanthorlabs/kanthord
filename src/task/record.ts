import { z } from "zod";
import { renderFrontmatter, splitFrontmatter } from "../frontmatter.ts";
import { keySchema } from "../key.ts";
import { commandSchema } from "../project/binding.ts";
import { projectIdSchema } from "../project/record.ts";
import { readProperty } from "../property.ts";
import { branchNameSchema } from "../repository/branch.ts";
import { readTaskBody, type TaskBody } from "./body.ts";

const textSchema = z.string();

const typeList = [
	"feat",
	"fix",
	"docs",
	"style",
	"refactor",
	"test",
	"chore",
] as const;

const statusList = [
	"pending",
	"available",
	"executing",
	"reviewing",
	"paused",
	"blocked",
	"completed",
	"discarded",
] as const;

const timeLimitForm =
	// allow-regex: a time limit is a whole number from 1, then m for minutes or h for hours
	/^[1-9][0-9]*[mh]$/;

const isListedOnce = (nameList: string[]) =>
	new Set(nameList).size === nameList.length;

const hasEntry = (commandByKey: Record<string, string>) =>
	Object.keys(commandByKey).length > 0;

const llmSchema = z.strictObject({ name: keySchema });

const draftSchema = z.strictObject({
	version: z.literal(1),
	name: keySchema,
	kind: z.literal("coding"),
	labels: z.record(z.string(), z.string()),
	dependencies: z.array(keySchema).refine(isListedOnce),
	bindings: z.strictObject({
		repository: z.strictObject({
			name: keySchema,
			ref_target: branchNameSchema.nullable(),
		}),
		llm: llmSchema,
	}),
	limits_time: z.string().regex(timeLimitForm),
	limits_retry: z.int().min(0),
	coding: z.strictObject({ type: z.enum(typeList) }),
	verification: z.record(keySchema, commandSchema).refine(hasEntry),
});

export const taskIdSchema = z.templateLiteral(["task_", z.uuidv7()]);

const storedSchema = z.strictObject({
	version: draftSchema.shape.version,
	id: taskIdSchema,
	project_id: projectIdSchema,
	...draftSchema.omit({ version: true }).shape,
	bindings: z.strictObject({
		repository: z.strictObject({
			name: keySchema,
			ref_target: branchNameSchema,
		}),
		llm: llmSchema,
	}),
});

export const recordSchema = storedSchema.extend({
	title: z.string(),
	requirement: z.string(),
	criterion: z.map(keySchema, z.string()),
});

export const stateSchema = z.strictObject({
	status: z.enum(statusList),
	worker_id: keySchema.nullable(),
	execution_id: z.templateLiteral(["execution_", z.uuidv7()]).nullable(),
	used_time: z.number(),
	used_retry: z.number(),
	available_at: z.number(),
	updated_at: z.number(),
});

export type TaskRecord = z.infer<typeof recordSchema>;
export type TaskState = z.infer<typeof stateSchema>;

export type TaskDraft = z.infer<typeof draftSchema> & TaskBody;

type Accepted<Frontmatter> = { record: Frontmatter & TaskBody };

type Rejected = { property: string | undefined };

type Read<Frontmatter> = Accepted<Frontmatter> | Rejected;

const readDocument = <Frontmatter>(
	text: string,
	schema: z.ZodType<Frontmatter>,
): Read<Frontmatter> => {
	const split = splitFrontmatter(text);
	if (split === undefined) return { property: undefined };
	const parsed = schema.safeParse(split.value);
	if (!parsed.success) return { property: readProperty(parsed.error) };
	const body = readTaskBody(split.below);
	if ("property" in body) return body;
	return { record: { ...parsed.data, ...body } };
};

export const readDraft = (text: string) => {
	const checkedText = z.parse(textSchema, text);
	return readDocument(checkedText, draftSchema);
};

export const readStored = (text: string) => {
	const checkedText = z.parse(textSchema, text);
	return readDocument(checkedText, storedSchema);
};

export const renderRecord = (record: TaskRecord) => {
	const checkedRecord = z.parse(recordSchema, record);
	const { title, requirement, criterion, ...property } = checkedRecord;
	const frontmatter = renderFrontmatter(property);
	const itemList = [...criterion]
		.map(([key, text]) => `- **${key}**: ${text}\n`)
		.join("");
	return `${frontmatter}\n# ${title}\n\n## Requirement\n\n${requirement}\n\n## Criterion\n\n${itemList}`;
};
