import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import { renderFrontmatter, splitFrontmatter } from "../frontmatter.ts";
import { readJsonObject } from "../json.ts";
import { keySchema } from "../key.ts";
import { commandSchema } from "../project/binding.ts";
import { projectArgumentSchema, projectIdSchema } from "../project/record.ts";
import { listProperty, readProperty } from "../property.ts";
import { branchNameSchema } from "../repository/branch.ts";
import {
	type BodyProperty,
	type BodyRead,
	readTaskBody,
	type TaskBody,
} from "./body.ts";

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

export const finishedList: (typeof statusList)[number][] = [
	"completed",
	"discarded",
];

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

const isTaskPath = (text: string) => {
	const [project, name, ...otherList] = text.split("/");
	return (
		otherList.length === 0 &&
		projectArgumentSchema.safeParse(project).success &&
		keySchema.safeParse(name).success
	);
};

export const taskArgumentSchema = z.union([
	taskIdSchema,
	z.string().refine(isTaskPath),
]);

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

const bodyShape = {
	title: z.string(),
	requirement: z.string(),
	criterion: z.map(keySchema, z.string()),
};

export const recordSchema = storedSchema.extend(bodyShape);

export const taskDraftSchema = draftSchema.extend(bodyShape);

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

type DraftRead = {
	record: TaskDraft | undefined;
	name: string | undefined;
	propertyList: string[];
	unmatchedList: string[];
};

type Accepted = { record: z.infer<typeof storedSchema> & TaskBody };

type Stated = { state: TaskState };

type StateRead = Stated | Rejected;

type Rejected = { property: string | undefined };

const verificationSchema = z.object({
	verification: draftSchema.shape.verification,
});

const namedSchema = z.object({ name: draftSchema.shape.name });

const bodyPropertyList: BodyProperty[] = ["title", "requirement", "criterion"];

const sample: TaskBody = {
	title: "x",
	requirement: "x",
	criterion: new Map([["x", "x"]]),
};

const renderBody = ({ title, requirement, criterion }: TaskBody) => {
	const itemList = [...criterion]
		.map(([key, text]) => `- **${key}**: ${text}\n`)
		.join("");
	return `\n# ${title}\n\n## Requirement\n\n${requirement}\n\n## Criterion\n\n${itemList}`;
};

const listChanged = ({ propertyList, content }: BodyRead) => {
	const written: TaskBody = {
		...content,
		...Object.fromEntries(
			propertyList.map((property) => [property, sample[property]]),
		),
	};
	const read = readTaskBody(renderBody(written));
	return bodyPropertyList.filter(
		(property) =>
			read.propertyList.includes(property) ||
			!isDeepStrictEqual(read.content[property], written[property]),
	);
};

const listUnmatched = (value: unknown, { propertyList, content }: BodyRead) => {
	const parsed = verificationSchema.safeParse(value);
	if (!parsed.success || propertyList.includes("criterion")) return [];
	const commandKeyList = Object.keys(parsed.data.verification);
	const { criterion } = content;
	return [
		...[...criterion.keys()].filter((key) => !commandKeyList.includes(key)),
		...commandKeyList.filter((key) => !criterion.has(key)),
	];
};

export const readDraft = (text: string): DraftRead | undefined => {
	const checkedText = z.parse(textSchema, text);
	const split = splitFrontmatter(checkedText);
	if (split === undefined) return undefined;
	const parsed = draftSchema.safeParse(split.value);
	const body = readTaskBody(split.below);
	const changedList = listChanged(body);
	const bodyList = [...new Set([...body.propertyList, ...changedList])];
	const frontmatterList = parsed.success ? [] : listProperty(parsed.error);
	const propertyList = [...frontmatterList, ...bodyList];
	const record =
		parsed.success && propertyList.length === 0
			? { ...parsed.data, ...body.content }
			: undefined;
	const checkedBody = { ...body, propertyList: bodyList };
	const unmatchedList = listUnmatched(split.value, checkedBody);
	const name = namedSchema.safeParse(split.value).data?.name;
	return { record, name, propertyList, unmatchedList };
};

export const readStored = (text: string): Accepted | Rejected => {
	const checkedText = z.parse(textSchema, text);
	const split = splitFrontmatter(checkedText);
	if (split === undefined) return { property: undefined };
	const parsed = storedSchema.safeParse(split.value);
	if (!parsed.success) return { property: readProperty(parsed.error) };
	const body = readTaskBody(split.below);
	const [property] = body.propertyList;
	if (property !== undefined) return { property };
	return { record: { ...parsed.data, ...body.content } };
};

export const readState = (text: string): StateRead => {
	const checkedText = z.parse(textSchema, text);
	const value = readJsonObject(checkedText);
	if (value === undefined) return { property: undefined };
	const parsed = stateSchema.safeParse(value);
	if (!parsed.success) return { property: readProperty(parsed.error) };
	return { state: parsed.data };
};

export const renderRecord = (record: TaskRecord) => {
	const checkedRecord = z.parse(recordSchema, record);
	const { title, requirement, criterion, ...property } = checkedRecord;
	const frontmatter = renderFrontmatter(property);
	return `${frontmatter}${renderBody({ title, requirement, criterion })}`;
};
