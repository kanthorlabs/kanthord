import { z } from "zod";
import { hasText, toLineFeed } from "../text.ts";
import { type ReasonOf, withReason } from "./reason.ts";

const nullCharacter = "\u0000";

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
	return text.includes(nullCharacter) ? "null_character" : undefined;
};

export const SectionText = withReason(
	z.string().overwrite(trimSection),
	sectionReasonOf,
);
