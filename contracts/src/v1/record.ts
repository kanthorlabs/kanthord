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

const readBody = <Row>(
	definition: RecordDefinition<Row>,
	document: Document,
): Body => {
	const scope = `error.${definition.entity}`;
	const columnByHeading = new Map(
		definition.sectionList.map((name) => [headingOf(name), name]),
	);
	const bodyList = document.nodeList.filter((node) => node.type !== "yaml");
	const headingList = bodyList.filter(
		(node) => node.type === "heading" && node.depth === 2,
	);
	const sectionByColumn: Record<string, string | null> = {};
	const errorList: KanthordError[] = [];
	const foundList: string[] = [];

	if (bodyList[0] !== undefined && bodyList[0] !== headingList[0]) {
		errorList.push(new RecordFormatError(`${scope}.body.text_before_section`));
	}
	for (const [position, heading] of headingList.entries()) {
		const title = heading.type === "heading" ? titleOf(heading) : "";
		const column = columnByHeading.get(title);
		if (column === undefined) {
			errorList.push(
				new RecordFormatError(`${scope}.section.unknown`, {
					detail: { heading: title },
				}),
			);
			continue;
		}
		if (foundList.includes(column)) {
			errorList.push(
				new RecordFormatError(`${scope}.${column}.duplicated_section`),
			);
		}
		const content = document.text
			.slice(
				heading.position?.end.offset,
				headingList[position + 1]?.position?.start.offset,
			)
			.trim();
		foundList.push(column);
		sectionByColumn[column] = content === "" ? null : content;
	}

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

const readFrontmatter = (
	entity: string,
	document: Document,
): Record<string, unknown> => {
	const scope = `error.${entity}.frontmatter`;
	const block = document.nodeList[0];
	if (block?.type !== "yaml") {
		throw new RecordFormatError(`${scope}.missing`);
	}
	try {
		const value: unknown = parse(block.value);
		if (isMap(value)) {
			return value;
		}
	} catch (cause) {
		const message = cause instanceof Error ? cause.message : String(cause);
		const reason = message.split("\n")[0] ?? "";
		throw new RecordFormatError(`${scope}.malformed`, {
			cause,
			detail: { reason: reason.endsWith(":") ? reason.slice(0, -1) : reason },
		});
	}
	throw new RecordFormatError(`${scope}.malformed`, {
		detail: { reason: "The frontmatter is not a map" },
	});
};

const reasonOf = (issue: Issue, value: unknown): string => {
	if (issue.code === "custom") {
		return issue.message;
	}
	if (issue.code === "invalid_type") {
		if (value === undefined) {
			return "missing";
		}
		return value === null ? "empty" : "invalid_type";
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
	for (const column of definition.sectionList) {
		if (column in columnByName) {
			errorList.push(new RecordFormatError(`${scope}.${column}.not_a_key`));
		}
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
	const frontmatter: Record<string, unknown> = { version: contractVersion };
	for (const [column, value] of Object.entries(row)) {
		if (!definition.sectionList.includes(column) && value !== undefined) {
			frontmatter[column] = value;
		}
	}
	const sectionList = definition.sectionList.map((column) => {
		const content = String(row[column] ?? "").trim();
		return content === ""
			? `## ${headingOf(column)}\n`
			: `## ${headingOf(column)}\n\n${content}\n`;
	});
	const text = `---\n${stringify(frontmatter)}---\n\n${sectionList.join("\n")}`;
	const body = readBody(definition, parseDocument(text));
	for (const column of definition.sectionList) {
		const isSame =
			(body.sectionByColumn[column] ?? "") === String(row[column] ?? "").trim();
		if (body.errorList.length > 0 || !isSame) {
			throw new RecordFormatError(`${scope}.${column}.heading_in_text`);
		}
	}
	return text;
};
