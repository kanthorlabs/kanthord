import { fromMarkdown } from "mdast-util-from-markdown";
import { frontmatterFromMarkdown } from "mdast-util-frontmatter";
import { frontmatter } from "micromark-extension-frontmatter";
import { parse, stringify } from "yaml";
import type { z } from "zod";
import { type KanthordError, throwAny } from "../error.ts";
import { RecordFormatError, RecordValueError } from "./error.ts";

export const contractVersion = 1;

export interface RecordDefinition<Row> {
	entity: string;
	schema: z.ZodType<Row>;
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
}

interface RowParams {
	candidate: unknown;
	missingList: string[];
}

type Issue = z.core.$ZodIssue;

const reasonByIssueCode: Record<string, string> = {
	too_small: "too_small",
	too_big: "too_big",
	invalid_format: "malformed_pattern",
	invalid_union: "malformed_pattern",
	invalid_value: "unknown_value",
	invalid_key: "malformed_key",
};

const headingOf = (column: string): string =>
	`${column.charAt(0).toUpperCase()}${column.slice(1).replaceAll("_", " ")}`;

const isMap = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" && value !== null && !Array.isArray(value);

const valueAt = (value: unknown, path: PropertyKey[]): unknown =>
	path.reduce<unknown>(
		(current, key) => (isMap(current) ? current[String(key)] : undefined),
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
		const content = document.text
			.slice(
				heading.position?.end.offset,
				headingList[position + 1]?.position?.start.offset,
			)
			.trim();
		return {
			title: titleOf(heading),
			column: columnList[position],
			content: content === "" ? null : content,
			isRepeated: columnList.indexOf(columnList[position]) < position,
		};
	});
};

const errorListOfSection = (
	scope: string,
	section: Section,
): KanthordError[] => {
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
	if (issue.code === "invalid_type") {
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

const errorListOfRow = <Row>(
	definition: RecordDefinition<Row>,
	params: RowParams,
): KanthordError[] => {
	const parsed = definition.schema.safeParse(params.candidate);
	return parsed.success
		? []
		: parsed.error.issues.flatMap((issue) =>
				errorListOfIssue(definition.entity, issue, params),
			);
};

export const readRecord = <Row>(
	definition: RecordDefinition<Row>,
	text: string,
): Row => {
	const scope = `error.${definition.entity}`;
	if (text.includes("\r")) {
		throw new RecordFormatError(`${scope}.file.carriage_return`);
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
		...errorListOfRow(definition, { candidate, missingList: body.missingList }),
	);
	throwAny(errorList, `${scope}.record.invalid`);
	return definition.schema.parse(candidate);
};

export const writeRecord = <Row extends Record<string, unknown>>(
	definition: RecordDefinition<Row>,
	row: Row,
): string => {
	const scope = `error.${definition.entity}`;
	throwAny(
		errorListOfRow(definition, { candidate: row, missingList: [] }),
		`${scope}.record.invalid`,
	);
	const frontmatter = {
		version: contractVersion,
		...Object.fromEntries(
			Object.entries(row).filter(
				([column, value]) =>
					!definition.sectionList.includes(column) && value !== undefined,
			),
		),
	};
	const sectionList = definition.sectionList.map((column) => {
		const content = String(row[column] ?? "").trim();
		return content === ""
			? `## ${headingOf(column)}\n`
			: `## ${headingOf(column)}\n\n${content}\n`;
	});
	const text = `---\n${stringify(frontmatter)}---\n\n${sectionList.join("\n")}`;
	const body = readBody(definition, parseDocument(text));
	const brokenColumn = definition.sectionList.find(
		(column) =>
			body.errorList.length > 0 ||
			(body.sectionByColumn[column] ?? "") !== String(row[column] ?? "").trim(),
	);
	if (brokenColumn !== undefined) {
		throw new RecordFormatError(`${scope}.${brokenColumn}.heading_in_text`);
	}
	return text;
};
