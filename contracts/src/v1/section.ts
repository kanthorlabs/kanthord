import { fromMarkdown } from "mdast-util-from-markdown";
import { z } from "zod";
import { hasText, toLineFeed } from "../text.ts";
import { type ReasonOf, withReason } from "./reason.ts";

const nullCharacter = "\u0000";
const sectionDepth = 2;
const headingStartList = ["#", "-"];

const canHoldHeading = (text: string): boolean =>
	text
		.split("\n")
		.some((line) =>
			headingStartList.some((start) => line.trimStart().startsWith(start)),
		);

const hasSectionHeading = (text: string): boolean =>
	canHoldHeading(text) &&
	fromMarkdown(text).children.some(
		(node) => node.type === "heading" && node.depth === sectionDepth,
	);

export const trimSection = (text: string): string => {
	const lineList = toLineFeed(text).split("\n");
	const first = lineList.findIndex(hasText);
	return first === -1 ? "" : lineList.slice(first).join("\n").trimEnd();
};

const sectionReasonOf: ReasonOf = (text) => {
	if (!hasText(text)) {
		return "empty";
	}
	if (text.includes("\r")) {
		return "carriage_return";
	}
	if (text.includes(nullCharacter)) {
		return "null_character";
	}
	return hasSectionHeading(text) ? "heading_in_text" : undefined;
};

export const SectionText = withReason(
	z.string().overwrite(trimSection),
	sectionReasonOf,
);
