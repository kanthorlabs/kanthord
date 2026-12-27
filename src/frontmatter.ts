import { parseDocument, stringify } from "yaml";
import { z } from "zod";

const recordForm =
	// allow-regex: splits a record into its frontmatter and the text below it
	/^---\n(?<frontmatter>(?:[^\n]*\n)*?)---(?:\n(?<below>[\s\S]*))?$/;

const textSchema = z.string();

const mappingSchema = z.record(z.string(), z.unknown());

const parseYaml = (text: string): unknown => {
	try {
		const document = parseDocument(text, { logLevel: "error" });
		const faultList = [...document.errors, ...document.warnings];
		return faultList.length === 0 ? document.toJS() : undefined;
	} catch {
		return undefined;
	}
};

export const splitFrontmatter = (text: string) => {
	const checkedText = z.parse(textSchema, text);
	const groupByName = recordForm.exec(checkedText)?.groups ?? {};
	const { frontmatter, below = "" } = groupByName;
	if (frontmatter === undefined) return undefined;
	const value = parseYaml(frontmatter);
	const isMapping = mappingSchema.safeParse(value).success;
	return isMapping ? { value, below } : undefined;
};

export const renderFrontmatter = (record: Record<string, unknown>) => {
	const checkedRecord = z.parse(mappingSchema, record);
	const frontmatter = stringify(checkedRecord, {
		lineWidth: 0,
		singleQuote: false,
	});
	return `---\n${frontmatter}---\n`;
};
