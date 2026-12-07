import { z } from "zod";
import { idOf } from "./id.ts";
import type { RecordDefinition } from "./record.ts";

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
		link: z.string().min(1).optional(),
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
