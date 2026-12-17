import { z } from "zod";
import { Commit } from "./agent.ts";
import { idOf } from "./id.ts";
import { ModelText, PlatformKind } from "./platform.ts";
import type { RecordDefinition } from "./record.ts";
import { LastSectionText } from "./section.ts";

const lastMoment = 8640000000000000;

export const Epoch = z.int().min(0).max(lastMoment);

export const unknownRevision = "unknown";
export const dirtySuffix = "-dirty";

const isRevision = (text: string): boolean => {
	const commit = text.endsWith(dirtySuffix)
		? text.slice(0, -dirtySuffix.length)
		: text;
	return text === unknownRevision || Commit.safeParse(commit).success;
};

export const Revision = z
	.string()
	.refine(isRevision, { message: "malformed_revision" });

const Count = z.int().min(0);

export const LlmMeasurement = z.strictObject({
	input: Count,
	output: Count,
	cache_read: Count,
	cache_write: Count,
	cost: z.number().min(0),
	turn: Count,
});
export type LlmMeasurement = z.infer<typeof LlmMeasurement>;

export const ToolMeasurement = z
	.strictObject({ call: Count, failed: Count, refused: Count })
	.refine((tool) => tool.failed + tool.refused <= tool.call, {
		message: "more_than_call",
	});
export type ToolMeasurement = z.infer<typeof ToolMeasurement>;

export const CorrectionMeasurement = z.strictObject({
	output: Count,
	state: Count,
});
export type CorrectionMeasurement = z.infer<typeof CorrectionMeasurement>;

export const Measurement = z.strictObject({
	llm: LlmMeasurement.optional(),
	tool: ToolMeasurement.optional(),
	correction: CorrectionMeasurement.optional(),
});
export type Measurement = z.infer<typeof Measurement>;

const isInOrder = (idList: string[]): boolean =>
	idList.every(
		(id, position) => position === 0 || (idList[position - 1] ?? "") <= id,
	);

export const Execution = z
	.strictObject({
		id: idOf("execution"),
		task_id: idOf("task"),
		worker_id: idOf("worker"),
		platform: z.enum(PlatformKind),
		model: ModelText,
		revision: Revision,
		started_at: Epoch,
		heartbeat_at: Epoch.optional(),
		ended_at: Epoch.optional(),
		evidence: z
			.array(idOf("evidence"))
			.refine((idList) => new Set(idList).size === idList.length, {
				message: "duplicated_id",
			})
			.refine(isInOrder, { message: "out_of_order" }),
		measurement: Measurement.optional(),
		error: LastSectionText.nullable(),
	})
	.refine(
		(execution) =>
			execution.ended_at === undefined ||
			execution.ended_at >= execution.started_at,
		{ message: "before_started_at", path: ["ended_at"] },
	)
	.refine(
		(execution) => execution.error === null || execution.ended_at !== undefined,
		{ message: "without_ended_at", path: ["error"] },
	)
	.refine(
		(execution) =>
			execution.measurement === undefined || execution.ended_at !== undefined,
		{ message: "without_ended_at", path: ["measurement"] },
	)
	.refine(
		(execution) =>
			execution.heartbeat_at === undefined ||
			execution.heartbeat_at >= execution.started_at,
		{ message: "before_started_at", path: ["heartbeat_at"] },
	)
	.refine(
		(execution) =>
			execution.heartbeat_at === undefined ||
			execution.ended_at === undefined ||
			execution.heartbeat_at <= execution.ended_at,
		{ message: "after_ended_at", path: ["heartbeat_at"] },
	);
export type Execution = z.infer<typeof Execution>;

export const executionDefinition: RecordDefinition<Execution> = {
	entity: "execution",
	schema: Execution,
	sectionList: ["error"],
};
