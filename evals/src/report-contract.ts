import { KanthordError } from "@kanthord/contracts/src/error.ts";
import { digit, isEvery } from "@kanthord/contracts/src/text.ts";
import { Commit } from "@kanthord/contracts/src/v1/agent.ts";
import { Revision } from "@kanthord/contracts/src/v1/execution.ts";
import { ModelText } from "@kanthord/contracts/src/v1/platform.ts";
import { z } from "zod";
import {
	AdmissionResult,
	Digest,
	ErrorCodeText,
	ScenarioName,
	SetKind,
} from "./contract.ts";

export class ReportError extends KanthordError {}

export const ReportErrorCode = {
	anchorUnknown: "error.report.anchor.unknown",
	scenarioMissing: "error.report.scenario.missing",
	fileInvalid: "error.report.file.invalid",
} as const;
export type ReportErrorCode =
	(typeof ReportErrorCode)[keyof typeof ReportErrorCode];

const runNameLength = 16;
const dateLength = 8;
const timeMark = "T";
const zoneMark = "Z";

const isRunName = (text: string): boolean =>
	text.length === runNameLength &&
	isEvery(text.slice(0, dateLength), digit) &&
	text.charAt(dateLength) === timeMark &&
	isEvery(text.slice(dateLength + 1, runNameLength - 1), digit) &&
	text.endsWith(zoneMark);

export const RunName = z.string().refine(isRunName, "malformed_run_name");

export const Edge = z.literal(["inside", "outside", "not_decided"]);
export type Edge = z.infer<typeof Edge>;

export const GainWord = z.literal(["better", "worse", "not_decided"]);
export type GainWord = z.infer<typeof GainWord>;

export const ScenarioWord = z.literal(["better", "worse", "same"]);
export type ScenarioWord = z.infer<typeof ScenarioWord>;

export const Cell = {
	aligned: "aligned",
	weak: "weak",
	strict: "strict",
	missed: "missed",
	unverified: "unverified",
} as const;
export type Cell = (typeof Cell)[keyof typeof Cell];

const Count = z.int().min(0);
const Share = z.number().min(0).max(1);
const Amount = z.number().min(0);
const Difference = z.number().min(-1).max(1);

export const ResultCount = z.strictObject({
	passed: Count,
	failed: Count,
	unpublished: Count,
	left_out: Count,
});
export type ResultCount = z.infer<typeof ResultCount>;

export const CellCount = z.strictObject({
	aligned: Count,
	weak: Count,
	strict: Count,
	missed: Count,
	unverified: Count,
});
export type CellCount = z.infer<typeof CellCount>;

export const Middle = z.strictObject({
	cost: Amount,
	token: Amount,
	turn: Amount,
	duration_ms: Amount,
});
export type Middle = z.infer<typeof Middle>;

export const LimitCount = z.strictObject({ time: Count, cost: Count });

const CorrectionPart = z.strictObject({ count: Count, passed: Count });

export const CorrectionCount = z.strictObject({
	output: CorrectionPart,
	state: CorrectionPart,
});
export type CorrectionCount = z.infer<typeof CorrectionCount>;

export const VariantSide = z.strictObject({
	arm: ScenarioName,
	model: ModelText,
	run: RunName,
});
export type VariantSide = z.infer<typeof VariantSide>;

export const VariantReport = z.strictObject({
	arm: ScenarioName,
	model: ModelText,
	revision: z.array(Revision),
	marked: z.boolean(),
	count: ResultCount,
	pass_rate: Share.optional(),
	pass_rate_low: Share.optional(),
	pass_rate_high: Share.optional(),
	reason: z.record(ErrorCodeText, Count),
	middle: Middle.optional(),
	limit: LimitCount,
	correction: CorrectionCount,
	signal: Count,
	cost: Amount,
	cell: CellCount.optional(),
	agreement: Share.optional(),
	agreement_low: Share.optional(),
	agreement_high: Share.optional(),
});
export type VariantReport = z.infer<typeof VariantReport>;

export const RatioReport = z.strictObject({
	variant: VariantSide,
	anchor: VariantSide,
	scenario: Count,
	ratio: Amount.optional(),
	low: Amount.optional(),
	high: Amount.optional(),
	lower_edge: Edge,
	upper_edge: Edge,
});
export type RatioReport = z.infer<typeof RatioReport>;

export const GainReport = z.strictObject({
	before: VariantSide,
	after: VariantSide,
	scenario: Count,
	gain: Difference,
	low: Difference,
	high: Difference,
	word: GainWord,
});
export type GainReport = z.infer<typeof GainReport>;

export const AgreementReport = z.strictObject({
	first: VariantSide,
	second: VariantSide,
	scenario: Count,
	agreement: Share,
	low: Share,
	high: Share,
});
export type AgreementReport = z.infer<typeof AgreementReport>;

export const TestCount = z.strictObject({ passed: Count, total: Count });

export const ScenarioVariantReport = z.strictObject({
	arm: ScenarioName,
	model: ModelText,
	count: ResultCount,
	test: TestCount,
	cell: CellCount.optional(),
	word: ScenarioWord.optional(),
});
export type ScenarioVariantReport = z.infer<typeof ScenarioVariantReport>;

export const ScenarioReport = z.strictObject({
	scenario: ScenarioName,
	digest: Digest,
	image: Digest.optional(),
	admission: z.enum(AdmissionResult),
	record: z.record(ScenarioName, Digest),
	variant: z.array(ScenarioVariantReport),
});
export type ScenarioReport = z.infer<typeof ScenarioReport>;

export const SetReport = z.strictObject({
	kind: z.enum(SetKind),
	commit: Commit.optional(),
	scenario: Count,
	admitted: Count,
});

export const Report = z.strictObject({
	version: z.literal(1),
	run: RunName,
	against: RunName.optional(),
	set: SetReport,
	variant: z.array(VariantReport),
	ratio: z.array(RatioReport),
	gain: z.array(GainReport),
	agreement: z.array(AgreementReport),
	scenario: z.array(ScenarioReport).optional(),
});
export type Report = z.infer<typeof Report>;
