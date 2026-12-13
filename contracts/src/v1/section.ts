import { fromMarkdown } from "mdast-util-from-markdown";
import { z } from "zod";
import { hasText, Text, toLineFeed } from "../text.ts";
import { reasonIssueListOf } from "./reason.ts";

const nullCharacter = "\u0000";
const sectionDepth = 2;
const sectionGap = "\n\n";
const nextSection = `${sectionGap}## Next`;
const headingStartList = ["#", "-"];
const blockStartList = [...headingStartList, "`", "~", "<"];

const hasLineStart = (text: string, startList: string[]): boolean =>
	text
		.split("\n")
		.some((line) =>
			startList.some((start) => line.trimStart().startsWith(start)),
		);

const sectionOffsetListOf = (text: string): number[] =>
	fromMarkdown(text).children.flatMap((node) =>
		node.type === "heading" && node.depth === sectionDepth
			? [node.position?.start.offset ?? 0]
			: [],
	);

const lastStructureReasonOf = (text: string): string | undefined =>
	hasLineStart(text, headingStartList) && sectionOffsetListOf(text).length > 0
		? "heading_in_text"
		: undefined;

const followedStructureReasonOf = (text: string): string | undefined => {
	if (!hasLineStart(text, blockStartList)) {
		return undefined;
	}
	const offsetList = sectionOffsetListOf(`${text}${nextSection}`);
	if (offsetList.some((offset) => offset < text.length)) {
		return "heading_in_text";
	}
	return offsetList.includes(text.length + sectionGap.length)
		? undefined
		: "unclosed_block";
};

const characterReasonOf = (text: string): string | undefined => {
	if (!hasText(text)) {
		return "empty";
	}
	if (text.includes("\r")) {
		return "carriage_return";
	}
	return text.includes(nullCharacter) ? "null_character" : undefined;
};

export const trimSection = (text: string): string => {
	const lineList = toLineFeed(z.parse(Text, text)).split("\n");
	const first = lineList.findIndex(hasText);
	return first === -1 ? "" : lineList.slice(first).join("\n").trimEnd();
};

export const SectionText = z
	.string()
	.overwrite(trimSection)
	.check((context) => {
		context.issues.push(
			...reasonIssueListOf(
				context.value,
				characterReasonOf(context.value) ??
					followedStructureReasonOf(context.value),
			),
		);
	});

export const LastSectionText = z
	.string()
	.overwrite(trimSection)
	.check((context) => {
		context.issues.push(
			...reasonIssueListOf(
				context.value,
				characterReasonOf(context.value) ??
					lastStructureReasonOf(context.value),
			),
		);
	});
