import { z } from "zod";
import type { Refusal } from "../error.ts";
import { renderFrontmatter, splitFrontmatter } from "../frontmatter.ts";
import { keySchema } from "../key.ts";
import { readProperty } from "../property.ts";
import { bindingSchema } from "./binding.ts";
import { type Body, readBody } from "./body.ts";

const textSchema = z.string();

const objectSchema = z.record(z.string(), z.unknown());

export const projectIdSchema = z.templateLiteral(["project_", z.uuidv7()]);

export const projectArgumentSchema = z.union([projectIdSchema, keySchema]);

const draftSchema = z.strictObject({
	version: z.literal(1),
	name: keySchema,
});

const storedSchema = draftSchema.extend({
	id: projectIdSchema,
});

const recordSchema = storedSchema.extend({
	title: z.string(),
	objective: z.string(),
	key_results: z.array(z.string()),
});

export const stateSchema = z.strictObject({
	status: z.enum(["stopped", "started"]),
	bindings: bindingSchema,
	updated_at: z.number(),
});

type ProjectRecord = z.infer<typeof recordSchema>;
export type ProjectState = z.infer<typeof stateSchema>;
type Stored = { state: ProjectState };
export type Project = ProjectRecord & Stored;
type Valid = { project: Project };
export type ProjectEntry = Valid | Refusal;

type Accepted<Frontmatter> = { record: Frontmatter & Body };

type Rejected = { property: string | undefined };

type Read<Frontmatter> = Accepted<Frontmatter> | Rejected;

type StateRead = Stored | Rejected;

const parseJson = (text: string): unknown => {
	try {
		return JSON.parse(text);
	} catch {
		return undefined;
	}
};

export const readState = (text: string): StateRead => {
	const checkedText = z.parse(textSchema, text);
	const value = parseJson(checkedText);
	if (!objectSchema.safeParse(value).success) return { property: undefined };
	const parsed = stateSchema.safeParse(value);
	if (!parsed.success) return { property: readProperty(parsed.error) };
	return { state: parsed.data };
};

const readDocument = <Frontmatter>(
	text: string,
	schema: z.ZodType<Frontmatter>,
): Read<Frontmatter> => {
	const split = splitFrontmatter(text);
	if (split === undefined) return { property: undefined };
	const parsed = schema.safeParse(split.value);
	if (!parsed.success) return { property: readProperty(parsed.error) };
	const body = readBody(split.below);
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

export const renderRecord = (record: ProjectRecord) => {
	const checkedRecord = z.parse(recordSchema, record);
	const { version, id, name, title, objective, key_results } = checkedRecord;
	const frontmatter = renderFrontmatter({ version, id, name });
	const itemList = key_results.map((text) => `- ${text}\n`).join("");
	return `${frontmatter}\n# ${title}\n\n## Objective\n\n${objective}\n\n## Key Results\n\n${itemList}`;
};
