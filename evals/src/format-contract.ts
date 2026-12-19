import { KanthordError } from "@kanthord/contracts/src/error.ts";
import {
	Epoch,
	Measurement,
	Revision,
} from "@kanthord/contracts/src/v1/execution.ts";
import { ModelText } from "@kanthord/contracts/src/v1/platform.ts";
import { z } from "zod";
import { Digest, ErrorCodeText, ScenarioName } from "./contract.ts";

export class FormatError extends KanthordError {}

export const FormatErrorCode = {
	repositoryRefused: "error.format.repository.refused",
	writingFailed: "error.format.writing.failed",
	writingSignalled: "error.format.writing.signalled",
	draftMissing: "error.format.draft.missing",
	verificationInvalid: "error.format.verification.invalid",
	recordTaskId: "error.format.record.task_id",
	recordInvalid: "error.format.record.invalid",
	commandFailed: "error.format.command.failed",
	verificationUnaligned: "error.format.verification.unaligned",
	writingUnchecked: "error.format.writing.unchecked",
	recordUnwritten: "error.format.record.unwritten",
	recordChanged: "error.format.record.changed",
} as const;
export type FormatErrorCode =
	(typeof FormatErrorCode)[keyof typeof FormatErrorCode];

export const WritingResult = {
	frozen: "frozen",
	refused: "refused",
} as const;
export type WritingResult = (typeof WritingResult)[keyof typeof WritingResult];

const hasErrorWithRefused = (writing: Record<string, unknown>): boolean =>
	(writing.error !== undefined) === (writing.result === WritingResult.refused);

export const Writing = z
	.strictObject({
		result: z.enum(WritingResult),
		error: ErrorCodeText.optional(),
		started_at: Epoch,
		ended_at: Epoch,
		measurement: Measurement.optional(),
	})
	.refine(hasErrorWithRefused, { message: "error_without_refused" });
export type Writing = z.infer<typeof Writing>;

interface WritingShape {
	digest?: string;
	writing: Writing[];
}

const hasDigestWithFrozen = (record: WritingShape): boolean =>
	(record.digest !== undefined) ===
	record.writing.some((writing) => writing.result === WritingResult.frozen);

const hasFrozenLast = (record: WritingShape): boolean =>
	record.writing
		.slice(0, -1)
		.every((writing) => writing.result === WritingResult.refused);

export const WritingRecord = z
	.strictObject({
		version: z.literal(1),
		scenario: ScenarioName,
		digest: Digest.optional(),
		model: ModelText,
		revision: Revision,
		writing: z.array(Writing).min(1),
	})
	.refine(hasDigestWithFrozen, { message: "digest_without_frozen" })
	.refine(hasFrozenLast, { message: "writing_after_frozen" });
export type WritingRecord = z.infer<typeof WritingRecord>;
