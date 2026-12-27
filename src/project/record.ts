import { z } from "zod";
import { renderFrontmatter, splitFrontmatter } from "../frontmatter.ts";
import { keySchema } from "../key.ts";
import { readProperty } from "../property.ts";
import { type Body, readBody } from "./body.ts";

const textSchema = z.string();

const draftSchema = z.strictObject({
	version: z.literal(1),
	name: keySchema,
});

const storedSchema = draftSchema.extend({
	id: z.templateLiteral(["project_", z.uuidv7()]),
});

const recordSchema = storedSchema.extend({
	title: z.string(),
	objective: z.string(),
	key_results: z.array(z.string()),
});

export const stateSchema = z.strictObject({
	status: z.enum(["stopped", "started"]),
	bindings: z.strictObject({
		repository: z.array(z.never()),
		llm: z.array(z.never()),
	}),
	updated_at: z.int(),
});

type ProjectRecord = z.infer<typeof recordSchema>;
export type ProjectState = z.infer<typeof stateSchema>;
type Stored = { state: ProjectState };
export type Project = ProjectRecord & Stored;

type Accepted<Frontmatter> = { record: Frontmatter & Body };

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
