import { z } from "zod";
import { isSingleLine } from "../text.ts";
import { idOf } from "./id.ts";
import type { RecordDefinition } from "./record.ts";
import { hasScheme, WebUrl } from "./url.ts";

const FilePath = z
	.string()
	.min(1)
	.refine((text) => !hasScheme(text), "unsupported_scheme");

const Link = z.union([WebUrl, FilePath]);

const Verification = z.strictObject({
	command: z.string().min(1),
	exit_code: z.int().min(0),
	duration_ms: z.int().min(0),
});

export const Evidence = z
	.strictObject({
		id: idOf("evidence"),
		execution_id: idOf("execution"),
		name: z.string().min(1).max(200).refine(isSingleLine, "not_single_line"),
		link: Link.optional(),
		verification: Verification.optional(),
		content: z.string().nullable(),
	})
	.refine(
		(evidence) => evidence.link !== undefined || evidence.content !== null,
		{ message: "missing_without_link", path: ["content"] },
	);
export type Evidence = z.infer<typeof Evidence>;

export const evidenceDefinition: RecordDefinition<Evidence> = {
	entity: "evidence",
	schema: Evidence,
	sectionList: ["content"],
};
