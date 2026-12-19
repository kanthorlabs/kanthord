import { KanthordError } from "@kanthord/contracts/src/error.ts";
import { Commit } from "@kanthord/contracts/src/v1/agent.ts";
import { z } from "zod";
import { ScenarioName } from "./contract.ts";
import { RunName } from "./report-contract.ts";

export class CalibrationError extends KanthordError {}

export class GateError extends KanthordError {}

export const CalibrationErrorCode = {
	publishedMissing: "error.calibration.published.missing",
	publishedUnavailable: "error.calibration.published.unavailable",
} as const;
export type CalibrationErrorCode =
	(typeof CalibrationErrorCode)[keyof typeof CalibrationErrorCode];

export const GateErrorCode = {
	variantMissing: "error.gate.variant.missing",
} as const;
export type GateErrorCode = (typeof GateErrorCode)[keyof typeof GateErrorCode];

export const PublishedModel = {
	opus: "claude-opus-4-8",
	sonnet: "claude-sonnet-4-6",
} as const;
export type PublishedModel =
	(typeof PublishedModel)[keyof typeof PublishedModel];

export const PUBLISHED_RELEASE = "v1.1";
export const PUBLISHED_LEVEL = "high";

export const PublishedTrial = z
	.strictObject({
		trial: z.int().min(0),
		passed: z.int().min(0),
	})
	.refine((value) => value.passed <= value.trial, {
		message: "passed_over_trial",
	});
export type PublishedTrial = z.infer<typeof PublishedTrial>;

export const Published = z.strictObject({
	version: z.literal(1),
	commit: Commit,
	release: z.literal(PUBLISHED_RELEASE),
	level: z.literal(PUBLISHED_LEVEL),
	scenario: z.record(
		ScenarioName,
		z.record(z.enum(PublishedModel), PublishedTrial),
	),
});
export type Published = z.infer<typeof Published>;

export const CheckWord = {
	passed: "passed",
	failed: "failed",
	inside: "inside",
	outside: "outside",
} as const;
export type CheckWord = (typeof CheckWord)[keyof typeof CheckWord];

export const Check = z.strictObject({
	word: z.enum(CheckWord),
	value: z.number().optional(),
	low: z.number().optional(),
	high: z.number().optional(),
});
export type Check = z.infer<typeof Check>;

export const Gate = z.strictObject({
	version: z.literal(1),
	run: z.array(RunName).length(4),
	same: Check,
	left_out: Check,
	anchor: Check,
	passed: z.boolean(),
});
export type Gate = z.infer<typeof Gate>;

export const CalibrationWord = {
	low: "low",
	notLow: "not_low",
} as const;
export type CalibrationWord =
	(typeof CalibrationWord)[keyof typeof CalibrationWord];

export const SOURCE_ARM = "f0-w1";
export const RECORD_ARM = "f1-r1-w1";
export const BASELINE_OPUS = "anthropic/claude-opus-5-5:high";
export const BASELINE_SONNET = "anthropic/claude-sonnet-5-5:high";

export const nearestModelByModel: Record<string, PublishedModel> = {
	"anthropic/claude-opus-5-5": PublishedModel.opus,
	"anthropic/claude-sonnet-5-5": PublishedModel.sonnet,
};
