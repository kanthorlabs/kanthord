import { z } from "zod";
import type { Failure, Refusal } from "../error.ts";
import { splitFrontmatter } from "../frontmatter.ts";
import { readProperty } from "../property.ts";

export const platformList = ["github", "local"] as const;

const nameForm =
	// allow-regex: a repository name is <org>/<name> in lower case, and no part is . or ..
	/^(?!\.{1,2}\/)[a-z0-9._-]+\/(?!\.{1,2}$)[a-z0-9._-]+$/;

const textSchema = z.string();

const sourceSchema = z.strictObject({ key: z.string(), file: z.string() });

export const repositoryNameSchema = z.string().regex(nameForm);

const recordSchema = z.strictObject({
	version: z.literal(1),
	name: repositoryNameSchema,
	address: z.string(),
	platform: z.enum(platformList),
	template_branch: z.string(),
	template_title: z.string(),
});

type RepositoryRecord = z.infer<typeof recordSchema>;
type RecordSource = z.infer<typeof sourceSchema>;
type ValidEntry = { record: RepositoryRecord };
export type RepositoryEntry = ValidEntry | Refusal;

const readFrontmatter = (text: string) => {
	const split = splitFrontmatter(text);
	return split?.below.trim() === "" ? split.value : undefined;
};

const refuseProperty = (file: string, property: string): Refusal => ({
	failure: {
		code: "error.repository.record.invalid",
		message: "The record is invalid.",
		detail: { file, property },
	},
});

export const parseRecord = (
	text: string,
	source: RecordSource,
): RepositoryEntry => {
	const checkedText = z.parse(textSchema, text);
	const checkedSource = z.parse(sourceSchema, source);
	const { key, file } = checkedSource;
	const value = readFrontmatter(checkedText);
	if (value === undefined) {
		const failure: Failure = {
			code: "error.repository.record.unreadable",
			message: "The record cannot be read.",
			detail: { file },
		};
		return { failure };
	}
	const parsed = recordSchema.safeParse(value);
	if (!parsed.success) {
		return refuseProperty(file, readProperty(parsed.error));
	}
	if (parsed.data.name !== key) return refuseProperty(file, "name");
	return { record: parsed.data };
};
