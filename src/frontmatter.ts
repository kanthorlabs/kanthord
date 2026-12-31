import {
	type Document,
	isAlias,
	isPair,
	isScalar,
	Parser,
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

const commentSchema = z.object({
	type: z.literal("comment"),
	offset: z.number(),
});

const refusedKey = "__proto__";

const listCommentOffset = (node: unknown): number[] => {
	const comment = commentSchema.safeParse(node);
	if (comment.success) return [comment.data.offset];
	return node instanceof Object
		? Object.values(node).flatMap(listCommentOffset)
		: [];
};

const isAfterText = (text: string, offset: number) => {
	const lineStart = text.lastIndexOf("\n", offset - 1) + 1;
	return [...text.slice(lineStart, offset)].some((letter) => letter !== " ");
};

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

export const listInlineCommentLine = (text: string) => {
	const checkedText = z.parse(textSchema, text);
	const frontmatter = recordForm.exec(checkedText)?.groups?.frontmatter ?? "";
	const offsetList = listCommentOffset([...new Parser().parse(frontmatter)]);
	return offsetList
		.filter((offset) => isAfterText(frontmatter, offset))
		.toSorted((first, second) => first - second)
		.map((offset) => frontmatter.slice(0, offset).split("\n").length + 1);
};

export const renderFrontmatter = (record: Record<string, unknown>) => {
	const checkedRecord = z.parse(mappingSchema, record);
	const frontmatter = stringify(checkedRecord, {
		lineWidth: 0,
		singleQuote: false,
	});
	return `---\n${frontmatter}---\n`;
};
