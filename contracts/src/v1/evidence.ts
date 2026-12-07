import { z } from "zod";
import { idOf } from "./id.ts";
import type { RecordDefinition } from "./record.ts";
import { WebUrl } from "./url.ts";

const FilePath = z
	.string()
	.min(1)
	.regex(
		/^(?![a-z][a-z0-9+.-]*:)/i,
		"The link has a scheme other than http or https.",
	);

const Link = z.union([WebUrl, FilePath], {
	error: "The link is not an http or https URL and not a path.",
});

const Verification = z.strictObject({
	command: z.string().min(1),
	exit_code: z.int().min(0),
	duration_ms: z.int().min(0),
});

export const Evidence = z
	.strictObject({
		id: idOf("evidence"),
		execution_id: idOf("execution"),
		name: z
			.string()
			.min(1)
			.max(200)
			.regex(/^[^\n]+$/),
		link: Link.optional(),
		verification: Verification.optional(),
		content: z.string().nullable(),
	})
	.refine(
		(evidence) => evidence.link !== undefined || evidence.content !== null,
		{ message: "An evidence has a link, a content, or both." },
	);
export type Evidence = z.infer<typeof Evidence>;

export const evidenceDefinition: RecordDefinition<Evidence> = {
	entity: "evidence",
	schema: Evidence,
	sectionList: ["content"],
};
