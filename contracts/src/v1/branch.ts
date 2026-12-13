import { z } from "zod";
import { Text } from "../text.ts";
import { LabelKey } from "./label.ts";
import { trimmed } from "./reason.ts";

export const BranchPartKind = {
	text: "text",
	taskId: "task_id",
	annotation: "annotation",
} as const;
export type BranchPartKind =
	(typeof BranchPartKind)[keyof typeof BranchPartKind];

export interface BranchPart {
	kind: BranchPartKind;
	value: string;
}

export const defaultBranchPattern = "kanthord/{task_id}";

const placeholderOpen = "{";
const placeholderClose = "}";
const annotationPrefix = "annotation.";

const placeholderOf = (name: string): BranchPart | undefined => {
	if (name === BranchPartKind.taskId) {
		return { kind: BranchPartKind.taskId, value: "" };
	}
	const key = name.slice(annotationPrefix.length);
	return name.startsWith(annotationPrefix) && LabelKey.safeParse(key).success
		? { kind: BranchPartKind.annotation, value: key }
		: undefined;
};

export const branchPartListOf = (text: string): BranchPart[] | undefined => {
	const pattern = z.parse(Text, text);
	const partList: BranchPart[] = [];
	let at = 0;
	while (at < pattern.length) {
		const open = pattern.indexOf(placeholderOpen, at);
		const text = pattern.slice(at, open === -1 ? pattern.length : open);
		if (text.includes(placeholderClose)) {
			return undefined;
		}
		if (text !== "") {
			partList.push({ kind: BranchPartKind.text, value: text });
		}
		if (open === -1) {
			return partList;
		}
		const close = pattern.indexOf(placeholderClose, open);
		const placeholder =
			close === -1 ? undefined : placeholderOf(pattern.slice(open + 1, close));
		if (placeholder === undefined) {
			return undefined;
		}
		partList.push(placeholder);
		at = close + 1;
	}
	return partList;
};

export const BranchPattern = trimmed()
	.min(1)
	.refine((text) => branchPartListOf(text) !== undefined, "malformed_pattern");
