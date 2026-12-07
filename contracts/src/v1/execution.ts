import { z } from "zod";
import { idOf } from "./id.ts";
import type { RecordDefinition } from "./record.ts";

const Epoch = z.int().min(0);

export const Execution = z
	.strictObject({
		id: idOf("execution"),
		task_id: idOf("task"),
		started_at: Epoch,
		ended_at: Epoch.optional(),
		evidence: z
			.array(idOf("evidence"))
			.refine((idList) => new Set(idList).size === idList.length, {
				message: "An evidence id appears twice.",
			}),
		error: z.string().nullable(),
	})
	.refine(
		(execution) =>
			execution.ended_at === undefined ||
			execution.ended_at >= execution.started_at,
		{ message: "ended_at is before started_at.", path: ["ended_at"] },
	);
export type Execution = z.infer<typeof Execution>;

export const executionDefinition: RecordDefinition<Execution> = {
	entity: "execution",
	schema: Execution,
	sectionList: ["error"],
};
