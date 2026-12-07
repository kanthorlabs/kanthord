import { parse, stringify } from "yaml";
import type { z } from "zod";

export const contractVersion = 1;

export interface RecordDefinition<Row> {
	entity: string;
	schema: z.ZodType<Row>;
	sectionList: string[];
}

export interface ReadResult<Row> {
	row: Row | undefined;
	faultList: string[];
}

interface Frontmatter {
	value: unknown;
	fault: string | undefined;
}

interface Body {
	sectionByColumn: Record<string, string | null>;
	faultList: string[];
}

const frontmatterPattern = /^---\n([\s\S]*?)\n---(?:\n|$)/;
const fencePattern = /^(`{3,}|~{3,})(.*)$/;
const headingPattern = /^## (.*)$/;

const headingOf = (column: string): string =>
	`${column.charAt(0).toUpperCase()}${column.slice(1).replaceAll("_", " ")}`;

const isMap = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" && value !== null && !Array.isArray(value);

const readBody = (text: string, sectionList: string[]): Body => {
	const columnByHeading = new Map(
		sectionList.map((column) => [headingOf(column), column]),
	);
	const textByColumn: Record<string, string> = {};
	const faultList: string[] = [];
	const foundList: string[] = [];
	let column: string | undefined;
	let openFence: string | undefined;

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
			} else if (line.trim() !== "") {
				faultList.push("The body holds text before the first section.");
			}
			continue;
		}
		const title = heading[1] ?? "";
		column = columnByHeading.get(title);
		if (column === undefined) {
			faultList.push(`The section "## ${title}" is unknown.`);
			continue;
		}
		if (foundList.includes(column)) {
			faultList.push(`The section "## ${title}" appears twice.`);
		}
		foundList.push(column);
		textByColumn[column] = "";
	}

	for (const column of sectionList) {
		if (!foundList.includes(column)) {
			faultList.push(`The section "## ${headingOf(column)}" is missing.`);
		}
	}
	const isOrdered =
		foundList.join("\n") ===
		sectionList.filter((column) => foundList.includes(column)).join("\n");
	if (!isOrdered) {
		faultList.push(
			`The sections are out of order. The order is ${sectionList.map((column) => `"## ${headingOf(column)}"`).join(", ")}.`,
		);
	}
	const sectionByColumn = Object.fromEntries(
		Object.entries(textByColumn).map(([column, text]) => [
			column,
			text.trim() === "" ? null : text.trim(),
		]),
	);
	return { sectionByColumn, faultList: [...new Set(faultList)] };
};

const readFrontmatter = (text: string): Frontmatter => {
	try {
		return { value: parse(text), fault: undefined };
	} catch (error) {
		const message = error instanceof Error ? error.message : String(error);
		return {
			value: undefined,
			fault: `The frontmatter is not valid YAML: ${message.split("\n")[0]?.replace(/:$/, ".")}`,
		};
	}
};

export const readRecord = <Row>(
	definition: RecordDefinition<Row>,
	text: string,
): ReadResult<Row> => {
	if (text.includes("\r")) {
		return {
			row: undefined,
			faultList: [
				"The file holds a CR character. The file uses LF line endings.",
			],
		};
	}
	const block = frontmatterPattern.exec(text);
	if (block === null) {
		return { row: undefined, faultList: ["The file has no frontmatter."] };
	}
	const { value: frontmatter, fault } = readFrontmatter(block[1] ?? "");
	if (!isMap(frontmatter)) {
		return {
			row: undefined,
			faultList: [fault ?? "The frontmatter is not a YAML map."],
		};
	}
	const { version, ...columnByName } = frontmatter;
	const body = readBody(text.slice(block[0].length), definition.sectionList);
	const faultList = [...body.faultList];
	if (version !== contractVersion) {
		faultList.push(`version: The version is not ${contractVersion}.`);
	}
	for (const column of definition.sectionList) {
		if (column in columnByName) {
			faultList.push(`${column}: The column is a section, not a key.`);
		}
	}
	const parsed = definition.schema.safeParse({
		...columnByName,
		...body.sectionByColumn,
	});
	if (!parsed.success) {
		for (const issue of parsed.error.issues) {
			const isMissingSection =
				issue.path.length === 1 &&
				definition.sectionList.includes(String(issue.path[0])) &&
				!(String(issue.path[0]) in body.sectionByColumn);
			if (!isMissingSection) {
				faultList.push(
					issue.path.length === 0
						? issue.message
						: `${issue.path.join(".")}: ${issue.message}`,
				);
			}
		}
	}
	return {
		row: parsed.success && faultList.length === 0 ? parsed.data : undefined,
		faultList,
	};
};

export const writeRecord = <Row extends Record<string, unknown>>(
	definition: RecordDefinition<Row>,
	row: Row,
): string => {
	definition.schema.parse(row);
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
		text.slice((frontmatterPattern.exec(text)?.[0] ?? "").length),
		definition.sectionList,
	);
	const isSame = definition.sectionList.every(
		(column) =>
			(body.sectionByColumn[column] ?? "") === String(row[column] ?? "").trim(),
	);
	if (body.faultList.length > 0 || !isSame) {
		throw new Error(
			`The text of a section of ${definition.entity} holds a level 2 heading outside a fenced code block.`,
		);
	}
	return text;
};
