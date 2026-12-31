import {
	type Document,
	isAlias,
	isPair,
	isScalar,
	parseDocument,
	stringify,
	visit,
} from "yaml";
import { z } from "zod";

const recordForm =
	// allow-regex: splits a record into its frontmatter and the text below it
	/^---\n(?<frontmatter>(?:[^\n]*\n)*?)---(?:\n(?<below>[\s\S]*))?$/;

const textSchema = z.string();

const mappingSchema = z.record(z.string(), z.unknown());

const refusedKey = "__proto__";

const hasRefusedKey = (document: Document.Parsed) => {
	const keyList: unknown[] = [];
	visit(document, (_, node) => {
		if (isPair(node)) keyList.push(node.key);
	});
	return keyList
		.map((key) => (isAlias(key) ? key.resolve(document) : key))
		.some((key) => isScalar(key) && key.value === refusedKey);
};

const parseYaml = (text: string): unknown => {
	try {
		const document = parseDocument(text, { logLevel: "error" });
		const faultList = [...document.errors, ...document.warnings];
		const isRefused = faultList.length > 0 || hasRefusedKey(document);
		return isRefused ? undefined : document.toJS();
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
