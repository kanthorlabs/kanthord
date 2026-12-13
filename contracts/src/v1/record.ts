import { fromMarkdown } from "mdast-util-from-markdown";
import { frontmatterFromMarkdown } from "mdast-util-frontmatter";
import { frontmatter } from "micromark-extension-frontmatter";
import { parse, stringify } from "yaml";
import { z } from "zod";
import { type KanthordError, throwAny } from "../error.ts";
import { Text, toLineFeed } from "../text.ts";
import { RecordFormatError, RecordValueError } from "./error.ts";
import { trimSection } from "./section.ts";

export const contractVersion = 1;

export const ColumnFileDefinition = z.object({
	entity: z.string(),
	schema: z.instanceof(z.ZodType),
});

export interface ColumnFileDefinition<Row> {
	entity: string;
	schema: z.ZodType<Row>;
}

export const RecordDefinition = ColumnFileDefinition.extend({
	sectionList: z.array(z.string()),
});

export interface RecordDefinition<Row> extends ColumnFileDefinition<Row> {
	sectionList: string[];
}

interface Body {
	sectionByColumn: Record<string, string | null>;
	missingList: string[];
	errorList: KanthordError[];
}

type Node = ReturnType<typeof fromMarkdown>["children"][number];

interface HeadingKind {
	type: "heading";
}

type Heading = Extract<Node, HeadingKind>;

interface Document {
	text: string;
	nodeList: Node[];
}

interface Section {
	title: string;
	column: string | undefined;
	content: string | null;
	isRepeated: boolean;
	isPlain: boolean;
}

interface FormatParams {
	columnByName: Record<string, unknown>;
	sectionByColumn: Record<string, string>;
}

const RowParams = z.object({
	candidate: z.unknown(),
	missingList: z.array(z.string()),
});
type RowParams = z.infer<typeof RowParams>;

type Issue = z.core.$ZodIssue;

const reasonByIssueCode: Record<string, string> = {
	too_small: "too_small",
	too_big: "too_big",
	invalid_format: "malformed_pattern",
	invalid_union: "malformed_pattern",
	invalid_value: "unknown_value",
	invalid_key: "malformed_key",
};

const forbiddenKey = "__proto__";
const byteOrderMark = "\uFEFF";
const nullCharacter = "\u0000";
const headingMark = "## ";

const headingOf = (column: string): string =>
	`${column.charAt(0).toUpperCase()}${column.slice(1).replaceAll("_", " ")}`;

const isMap = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" && value !== null && !Array.isArray(value);

const isContainer = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" && value !== null;

const valueAt = (value: unknown, path: PropertyKey[]): unknown =>
	path.reduce<unknown>(
		(current, key) => (isContainer(current) ? current[String(key)] : undefined),
		value,
	);

const parseDocument = (text: string): Document => ({
	text,
	nodeList: fromMarkdown(text, {
		extensions: [frontmatter(["yaml"])],
		mdastExtensions: [frontmatterFromMarkdown(["yaml"])],
	}).children,
});

const titleOf = (heading: Heading): string =>
	heading.children
		.map((child) => ("value" in child ? child.value : ""))
		.join("");

const bodyListOf = (document: Document): Node[] =>
	document.nodeList.filter((node) => node.type !== "yaml");

const isSectionHeading = (node: Node): node is Heading =>
	node.type === "heading" && node.depth === 2;

const sectionListOf = <Row>(
	definition: RecordDefinition<Row>,
	document: Document,
): Section[] => {
	const columnByHeading = new Map(
		definition.sectionList.map((name) => [headingOf(name), name]),
	);
	const headingList = bodyListOf(document).filter(isSectionHeading);
	const columnList = headingList.map((heading) =>
		columnByHeading.get(titleOf(heading)),
	);
	return headingList.map((heading, position) => {
		const title = titleOf(heading);
		const source = document.text.slice(
			heading.position?.start.offset,
			heading.position?.end.offset,
		);
		const content = trimSection(
			document.text.slice(
				heading.position?.end.offset,
				headingList[position + 1]?.position?.start.offset,
			),
		);
		return {
			title,
			column: columnList[position],
			content: content === "" ? null : content,
			isRepeated: columnList.indexOf(columnList[position]) < position,
			isPlain:
				source.trimStart().startsWith(headingMark.trim()) &&
				heading.children.every((child) => child.type === "text"),
		};
	});
};

const errorListOfSection = (
	scope: string,
	section: Section,
): KanthordError[] => {
	if (!section.isPlain) {
		return [
			new RecordFormatError(`${scope}.section.malformed_heading`, {
				detail: { heading: section.title },
			}),
		];
	}
	if (section.column === undefined) {
		return [
			new RecordFormatError(`${scope}.section.unknown`, {
				detail: { heading: section.title },
			}),
		];
	}
	return section.isRepeated
		? [new RecordFormatError(`${scope}.${section.column}.duplicated_section`)]
		: [];
};

const readBody = <Row>(
	definition: RecordDefinition<Row>,
	document: Document,
): Body => {
	const scope = `error.${definition.entity}`;
	const first = bodyListOf(document)[0];
	const sectionList = sectionListOf(definition, document);
	const foundList = sectionList.flatMap((section) => section.column ?? []);
	const sectionByColumn = Object.fromEntries(
		sectionList.flatMap((section) =>
			section.column === undefined ? [] : [[section.column, section.content]],
		),
	);
	const errorList: KanthordError[] = [];

	if (first !== undefined && !isSectionHeading(first)) {
		errorList.push(new RecordFormatError(`${scope}.body.text_before_section`));
	}
	errorList.push(
		...sectionList.flatMap((section) => errorListOfSection(scope, section)),
	);

	const missingList = definition.sectionList.filter(
		(name) => !foundList.includes(name),
	);
	for (const name of missingList) {
		errorList.push(new RecordFormatError(`${scope}.${name}.missing_section`));
	}
	const expectedOrder = definition.sectionList.filter((name) =>
		foundList.includes(name),
	);
	if ([...new Set(foundList)].join("\n") !== expectedOrder.join("\n")) {
		errorList.push(new RecordFormatError(`${scope}.section.out_of_order`));
	}
	return { sectionByColumn, missingList, errorList };
};

const parseYaml = (scope: string, text: string): unknown => {
	try {
		return parse(text);
	} catch (cause) {
		const message = cause instanceof Error ? cause.message : String(cause);
		const reason = message.split("\n")[0] ?? "";
		throw new RecordFormatError(`${scope}.malformed`, {
			cause,
			detail: { reason: reason.endsWith(":") ? reason.slice(0, -1) : reason },
		});
	}
};

const readFrontmatter = (
	entity: string,
	document: Document,
): Record<string, unknown> => {
	const scope = `error.${entity}.frontmatter`;
	const block = document.nodeList[0];
	if (block?.type !== "yaml") {
		throw new RecordFormatError(`${scope}.missing`);
	}
	const value = parseYaml(scope, block.value);
	if (!isMap(value)) {
		throw new RecordFormatError(`${scope}.malformed`, {
			detail: { reason: "The frontmatter is not a map" },
		});
	}
	return value;
};

const typeReasonOf = (value: unknown): string => {
	if (value === undefined) {
		return "missing";
	}
	return value === null ? "empty" : "invalid_type";
};

const reasonOf = (issue: Issue, value: unknown): string => {
	if (issue.code === "custom") {
		return issue.message;
	}
	if (issue.code === "invalid_type" || value === undefined) {
		return typeReasonOf(value);
	}
	return reasonByIssueCode[issue.code] ?? "invalid_value";
};

const errorListOfIssue = (
	entity: string,
	issue: Issue,
	params: RowParams,
): KanthordError[] => {
	const scope = `error.${entity}`;
	const column =
		issue.path[0] === undefined ? undefined : String(issue.path[0]);
	const detail = { path: issue.path.join(".") };
	if (issue.code === "unrecognized_keys") {
		return issue.keys.map((key) =>
			column === undefined
				? new RecordValueError(`${scope}.column.unknown`, {
						detail: { column: key },
					})
				: new RecordValueError(`${scope}.${column}.unknown_key`, {
						detail: { ...detail, key },
					}),
		);
	}
	if (column !== undefined && params.missingList.includes(column)) {
		return [];
	}
	const reason = reasonOf(issue, valueAt(params.candidate, issue.path));
	return [
		new RecordValueError(`${scope}.${column ?? "record"}.${reason}`, {
			detail,
		}),
	];
};

export const errorListOfRow = <Row>(
	definition: ColumnFileDefinition<Row>,
	params: RowParams,
): KanthordError[] => {
	z.parse(ColumnFileDefinition, definition);
	z.parse(RowParams, params);
	const parsed = definition.schema.safeParse(params.candidate);
	return parsed.success
		? []
		: parsed.error.issues.flatMap((issue) =>
				errorListOfIssue(definition.entity, issue, params),
			);
};

const forbiddenPathListOf = (value: unknown, path: string[]): string[][] => {
	if (Array.isArray(value)) {
		return value.flatMap((item, position) =>
			forbiddenPathListOf(item, [...path, String(position)]),
		);
	}
	if (!isMap(value)) {
		return [];
	}
	return Object.keys(value).flatMap((key) =>
		key === forbiddenKey
			? [[...path, key]]
			: forbiddenPathListOf(value[key], [...path, key]),
	);
};

export const forbiddenKeyPathListOf = (value: unknown): string[][] =>
	forbiddenPathListOf(z.parse(z.unknown(), value), []);

const errorListOfKey = (
	entity: string,
	columnByName: Record<string, unknown>,
): KanthordError[] =>
	forbiddenPathListOf(columnByName, [])
		.filter((path) => path.length > 1)
		.map(
			(path) =>
				new RecordValueError(`error.${entity}.${path[0]}.malformed_key`, {
					detail: { path: path.join(".") },
				}),
		);

const sanitizeFile = (text: string): string =>
	toLineFeed(
		text.startsWith(byteOrderMark) ? text.slice(byteOrderMark.length) : text,
	);

const fileReasonOf = (text: string): string | undefined => {
	if (text.includes("\r")) {
		return "carriage_return";
	}
	return text.includes(nullCharacter) ? "null_character" : undefined;
};

export const readRecord = <Row>(
	definition: RecordDefinition<Row>,
	file: string,
): Row => {
	z.parse(RecordDefinition, definition);
	const content = z.safeParse(Text, file);
	const scope = `error.${definition.entity}`;
	if (!content.success) {
		throw new RecordFormatError(`${scope}.file.invalid_type`);
	}
	const text = sanitizeFile(content.data);
	const fileReason = fileReasonOf(text);
	if (fileReason !== undefined) {
		throw new RecordFormatError(`${scope}.file.${fileReason}`);
	}
	const document = parseDocument(text);
	const { version, ...columnByName } = readFrontmatter(
		definition.entity,
		document,
	);
	const body = readBody(definition, document);
	const errorList = [...body.errorList];
	if (version !== contractVersion) {
		errorList.push(
			new RecordFormatError(`${scope}.version.unsupported`, {
				detail: { version },
			}),
		);
	}
	const misplacedList = definition.sectionList.filter(
		(column) => column in columnByName,
	);
	for (const column of misplacedList) {
		errorList.push(new RecordFormatError(`${scope}.${column}.not_a_key`));
	}
	const candidate = { ...columnByName, ...body.sectionByColumn };
	errorList.push(
		...errorListOfKey(definition.entity, columnByName),
		...errorListOfRow(definition, { candidate, missingList: body.missingList }),
	);
	throwAny(errorList, `${scope}.record.invalid`);
	return definition.schema.parse(candidate);
};

const formatRecord = <Row>(
	definition: RecordDefinition<Row>,
	params: FormatParams,
): string => {
	const frontmatter = {
		version: contractVersion,
		...Object.fromEntries(
			Object.entries(params.columnByName).filter(
				([column, value]) =>
					!definition.sectionList.includes(column) && value !== undefined,
			),
		),
	};
	const sectionList = definition.sectionList.map((column) => {
		const content = params.sectionByColumn[column] ?? "";
		return content === ""
			? `${headingMark}${headingOf(column)}\n`
			: `${headingMark}${headingOf(column)}\n\n${content}\n`;
	});
	return `---\n${stringify(frontmatter)}---\n\n${sectionList.join("\n")}`;
};

const RowValue = z.record(z.string(), z.unknown());

export const writeRecord = <Row extends Record<string, unknown>>(
	definition: RecordDefinition<Row>,
	row: Row,
): string => {
	z.parse(RecordDefinition, definition);
	z.parse(RowValue, row);
	const scope = `error.${definition.entity}`;
	throwAny(
		[
			...errorListOfKey(definition.entity, row),
			...errorListOfRow(definition, { candidate: row, missingList: [] }),
		],
		`${scope}.record.invalid`,
	);
	const columnByName: Record<string, unknown> = {
		...definition.schema.parse(row),
	};
	const sectionByColumn = Object.fromEntries(
		definition.sectionList.map((column) => [
			column,
			String(columnByName[column] ?? ""),
		]),
	);
	const text = formatRecord(definition, { columnByName, sectionByColumn });
	const body = readBody(definition, parseDocument(text));
	const brokenColumn = definition.sectionList.find(
		(column) =>
			body.errorList.length > 0 ||
			(body.sectionByColumn[column] ?? "") !== sectionByColumn[column],
	);
	if (brokenColumn !== undefined) {
		throw new RecordFormatError(`${scope}.${brokenColumn}.heading_in_text`);
	}
	return text;
};
