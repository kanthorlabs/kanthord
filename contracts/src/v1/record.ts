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

interface RowParams {
	candidate: unknown;
	missingList: string[];
}

type Issue = z.core.$ZodIssue;

const frontmatterPattern = /^---\n([\s\S]*?)\n---(?:\n|$)/;
const fencePattern = /^(`{3,}|~{3,})(.*)$/;
const headingPattern = /^## (.*)$/;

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

const readBody = <Row>(
	definition: RecordDefinition<Row>,
	text: string,
): Body => {
	const scope = `error.${definition.entity}`;
	const columnByHeading = new Map(
		definition.sectionList.map((name) => [headingOf(name), name]),
	);
	const textByColumn: Record<string, string> = {};
	const errorList: KanthordError[] = [];
	const foundList: string[] = [];
	let column: string | undefined;
	let openFence: string | undefined;
	let hasHeading = false;
	let hasTextBefore = false;

	for (const line of text.split("\n")) {
		const fence = fencePattern.exec(line);
		if (fence !== null) {
			const marker = fence[1] ?? "";
			const isClosing =
				openFence !== undefined &&
				marker.startsWith(openFence) &&
				fence[2]?.trim() === "";
			if (openFence === undefined) {
				openFence = marker;
			} else if (isClosing) {
				openFence = undefined;
			}
		}
		const heading = openFence !== undefined ? null : headingPattern.exec(line);
		if (heading === null) {
			if (column !== undefined) {
				textByColumn[column] = `${textByColumn[column]}${line}\n`;
			} else if (line.trim() !== "" && !hasHeading) {
				hasTextBefore = true;
			}
			continue;
		}
		const title = heading[1] ?? "";
		hasHeading = true;
		column = columnByHeading.get(title);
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
		foundList.push(column);
		textByColumn[column] = "";
	}

	if (hasTextBefore) {
		errorList.push(new RecordFormatError(`${scope}.body.text_before_section`));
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
	const sectionByColumn = Object.fromEntries(
		Object.entries(textByColumn).map(([name, content]) => [
			name,
			content.trim() === "" ? null : content.trim(),
		]),
	);
	return { sectionByColumn, missingList, errorList };
};

const readFrontmatter = (
	entity: string,
	text: string,
): Record<string, unknown> => {
	const scope = `error.${entity}.frontmatter`;
	const block = frontmatterPattern.exec(text);
	if (block === null) {
		throw new RecordFormatError(`${scope}.missing`);
	}
	try {
		const frontmatter: unknown = parse(block[1] ?? "");
		if (isMap(frontmatter)) {
			return frontmatter;
		}
	} catch (cause) {
		const message = cause instanceof Error ? cause.message : String(cause);
		throw new RecordFormatError(`${scope}.malformed`, {
			cause,
			detail: { reason: message.split("\n")[0]?.replace(/:$/, "") },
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
	const { version, ...columnByName } = readFrontmatter(definition.entity, text);
	const body = readBody(
		definition,
		text.slice((frontmatterPattern.exec(text)?.[0] ?? "").length),
	);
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
	const body = readBody(
		definition,
		text.slice((frontmatterPattern.exec(text)?.[0] ?? "").length),
	);
	for (const column of definition.sectionList) {
		const isSame =
			(body.sectionByColumn[column] ?? "") === String(row[column] ?? "").trim();
		if (body.errorList.length > 0 || !isSame) {
			throw new RecordFormatError(`${scope}.${column}.heading_in_text`);
		}
	}
	return text;
};
