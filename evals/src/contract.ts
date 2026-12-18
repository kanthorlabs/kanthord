import { KanthordError } from "@kanthord/contracts/src/error.ts";
import {
	digit,
	hasControlCharacter,
	hasWhitespace,
	isEvery,
	lowerLetter,
} from "@kanthord/contracts/src/text.ts";
import { Commit } from "@kanthord/contracts/src/v1/agent.ts";
import { WorkerKind } from "@kanthord/contracts/src/v1/client.ts";
import { Epoch } from "@kanthord/contracts/src/v1/execution.ts";
import { idOf } from "@kanthord/contracts/src/v1/id.ts";
import { AbsolutePath } from "@kanthord/contracts/src/v1/path.ts";
import { ModelText } from "@kanthord/contracts/src/v1/platform.ts";
import { asLine, trimmed } from "@kanthord/contracts/src/v1/reason.ts";
import { RepositoryBinding } from "@kanthord/contracts/src/v1/repository.ts";
import {
	LastSectionText,
	SectionText,
} from "@kanthord/contracts/src/v1/section.ts";
import { Task } from "@kanthord/contracts/src/v1/task.ts";
import { z } from "zod";

export class ScenarioError extends KanthordError {}

export class GradeError extends KanthordError {}

export class DeepsweError extends KanthordError {}

export class EvaluationError extends KanthordError {}

export const ScenarioErrorCode = {
	recordInvalid: "error.scenario.record.invalid",
	imageFailed: "error.scenario.image.failed",
	environmentUnusable: "error.scenario.environment.unusable",
	remoteAhead: "error.scenario.remote.ahead",
	admissionRefused: "error.scenario.admission.refused",
	engineSmall: "error.scenario.engine.small",
	engineArchitecture: "error.scenario.engine.architecture",
	imageRepository: "error.scenario.image.repository",
	positionMismatch: "error.scenario.position.mismatch",
	requirementChanged: "error.scenario.requirement.changed",
} as const;
export type ScenarioErrorCode =
	(typeof ScenarioErrorCode)[keyof typeof ScenarioErrorCode];

export const GradeErrorCode = {
	verifierUnavailable: "error.grade.verifier.unavailable",
	branchAmbiguous: "error.grade.branch.ambiguous",
	rewardMissing: "error.grade.reward.missing",
	rewardMismatch: "error.grade.reward.mismatch",
} as const;
export type GradeErrorCode =
	(typeof GradeErrorCode)[keyof typeof GradeErrorCode];

export const DeepsweErrorCode = {
	fetchFailed: "error.deepswe.fetch.failed",
	directoryChanged: "error.deepswe.directory.changed",
	taskInvalid: "error.deepswe.task.invalid",
	imageUnlisted: "error.deepswe.image.unlisted",
	imageStale: "error.deepswe.image.stale",
	imageUnavailable: "error.deepswe.image.unavailable",
	nameDuplicated: "error.deepswe.name.duplicated",
} as const;

export const EvaluationErrorCode = {
	fileInvalid: "error.evaluation.file.invalid",
	setEmpty: "error.evaluation.set.empty",
	formatMissing: "error.evaluation.format.missing",
	formatChanged: "error.evaluation.format.changed",
	executionLeftOut: "error.evaluation.execution.left_out",
	executionAbandoned: "error.evaluation.execution.abandoned",
	runUnknown: "error.evaluation.run.unknown",
	limitCost: "error.evaluation.limit.cost",
	sizeSmaller: "error.evaluation.size.smaller",
} as const;
export type EvaluationErrorCode =
	(typeof EvaluationErrorCode)[keyof typeof EvaluationErrorCode];
export type DeepsweErrorCode =
	(typeof DeepsweErrorCode)[keyof typeof DeepsweErrorCode];

export const ImageKind = {
	environment: "environment",
	agent: "agent",
	verifier: "verifier",
} as const;
export type ImageKind = (typeof ImageKind)[keyof typeof ImageKind];

const positionSeparator = "#";
const positionLength = 40;
const commitAlphabet = `${digit}abcdef`;
const scenarioNameAlphabet = `${lowerLetter}${digit}-`;
const scenarioNameLengthLimit = 100;
const digestPrefix = "sha256:";
const digestLength = 64;
const commitStartMinimum = 7;
const tagSeparator = ":";
const pathSeparator = "/";
const localHost = "localhost";

const isAtCommit = (text: string): boolean => {
	const position = text.slice(text.indexOf(positionSeparator) + 1);
	return (
		text.includes(positionSeparator) &&
		position.length === positionLength &&
		isEvery(position, commitAlphabet)
	);
};

const isScenarioName = (text: string): boolean =>
	text !== "" && !text.startsWith("-") && isEvery(text, scenarioNameAlphabet);

const isDigest = (text: string): boolean => {
	const hex = text.slice(digestPrefix.length);
	return (
		text.startsWith(digestPrefix) &&
		hex.length === digestLength &&
		isEvery(hex, commitAlphabet)
	);
};

const isCommitStart = (text: string): boolean =>
	text.length >= commitStartMinimum &&
	text.length <= positionLength &&
	isEvery(text, commitAlphabet);

export interface ImageReferencePart {
	host: string;
	repository: string;
	tag: string;
}

const isHost = (text: string): boolean =>
	text === localHost || text.includes(".") || text.includes(tagSeparator);

export const imageReferencePartOf = (
	text: string,
): ImageReferencePart | undefined => {
	const input = z.parse(z.string(), text);
	const slash = input.indexOf(pathSeparator);
	const colon = input.lastIndexOf(tagSeparator);
	const host = input.slice(0, Math.max(slash, 0));
	const isReference =
		slash > 0 &&
		colon > input.lastIndexOf(pathSeparator) &&
		colon < input.length - 1 &&
		isHost(host) &&
		!input.includes("@") &&
		!hasWhitespace(input) &&
		!hasControlCharacter(input);
	return isReference
		? {
				host,
				repository: input.slice(0, colon),
				tag: input.slice(colon + 1),
			}
		: undefined;
};

export const CommitStart = z
	.string()
	.refine(isCommitStart, "malformed_commit_start");

export const ImageReference = z
	.string()
	.refine(
		(text) => imageReferencePartOf(text) !== undefined,
		"malformed_image_reference",
	);

export const ScenarioName = z
	.string()
	.max(scenarioNameLengthLimit)
	.refine(isScenarioName, "malformed_name");

export const Digest = z.string().refine(isDigest, "malformed_digest");

export const TestName = asLine(trimmed().min(1));

interface TestNameList {
	fail_to_pass: string[];
	pass_to_pass: string[];
}

const hasNoSharedName = (scenario: TestNameList): boolean => {
	const nameList = [...scenario.fail_to_pass, ...scenario.pass_to_pass];
	return new Set(nameList).size === nameList.length;
};

export const Scenario = z
	.strictObject({
		version: z.literal(1),
		repository: RepositoryBinding.refine(isAtCommit, "position_not_a_commit"),
		fail_to_pass: z.array(TestName).min(1),
		pass_to_pass: z.array(TestName),
	})
	.refine(hasNoSharedName, { message: "duplicated_test" });
export type Scenario = z.infer<typeof Scenario>;

export const ScenarioTask = Task.pick({
	name: true,
	label: true,
	verification: true,
}).extend({ requirement: SectionText, criterion: LastSectionText });
export type ScenarioTask = z.infer<typeof ScenarioTask>;

export const CtrfReport = z.looseObject({
	results: z.looseObject({
		tests: z.array(z.looseObject({ name: z.string(), status: z.string() })),
	}),
});
export type CtrfReport = z.infer<typeof CtrfReport>;

export const TestResult = z.literal(["passed", "failed"]);
export type TestResult = z.infer<typeof TestResult>;

export const GradeResult = {
	passed: "passed",
	failed: "failed",
	unpublished: "unpublished",
	leftOut: "left_out",
} as const;
export type GradeResult = (typeof GradeResult)[keyof typeof GradeResult];

const runKeyList = [
	"commit",
	"fail_to_pass",
	"pass_to_pass",
	"started_at",
	"ended_at",
] as const;

const errorCodePrefix = "error.";
const errorCodeLengthLimit = 100;
const errorCodePartAlphabet = `${lowerLetter}${digit}_`;

const isErrorCodeText = (text: string): boolean =>
	text.length <= errorCodeLengthLimit &&
	text.startsWith(errorCodePrefix) &&
	text
		.slice(errorCodePrefix.length)
		.split(".")
		.every((part) => part !== "" && isEvery(part, errorCodePartAlphabet));

export const ErrorCodeText = z
	.string()
	.refine(isErrorCodeText, "malformed_error_code");

const isRunResult = (result: unknown): boolean =>
	result === GradeResult.passed || result === GradeResult.failed;

const hasRunWithResult = (grade: Record<string, unknown>): boolean => {
	const isRun = isRunResult(grade.result);
	return runKeyList.every((key) => (grade[key] !== undefined) === isRun);
};

const hasErrorWithLeftOut = (grade: Record<string, unknown>): boolean =>
	(grade.error !== undefined) === (grade.result === GradeResult.leftOut);

const hasIdWithResult = (grade: Record<string, unknown>): boolean => {
	const hasTask = grade.task_id !== undefined;
	const isBoth = hasTask === (grade.execution_id !== undefined);
	return isBoth && (hasTask || grade.result === GradeResult.leftOut);
};

export const UnpublishedChangeResult = {
	passed: "passed",
	failed: "failed",
	error: "error",
} as const;
export type UnpublishedChangeResult =
	(typeof UnpublishedChangeResult)[keyof typeof UnpublishedChangeResult];

const isTestListResult = (result: unknown): boolean =>
	result === UnpublishedChangeResult.passed ||
	result === UnpublishedChangeResult.failed;

const hasTestListWithRun = (change: Record<string, unknown>): boolean => {
	const isRun = isTestListResult(change.result);
	return ["fail_to_pass", "pass_to_pass"].every(
		(key) => (change[key] !== undefined) === isRun,
	);
};

const hasErrorWithError = (change: Record<string, unknown>): boolean =>
	(change.error !== undefined) ===
	(change.result === UnpublishedChangeResult.error);

export const UnpublishedChange = z
	.strictObject({
		result: z.enum(UnpublishedChangeResult),
		commit: Commit,
		fail_to_pass: z.record(TestName, TestResult).optional(),
		pass_to_pass: z.record(TestName, TestResult).optional(),
		error: ErrorCodeText.optional(),
		started_at: Epoch,
		ended_at: Epoch,
	})
	.refine(hasTestListWithRun, { message: "without_run" })
	.refine(hasErrorWithError, { message: "without_error" });
export type UnpublishedChange = z.infer<typeof UnpublishedChange>;

const hasUnpublishedChangeWithUnpublished = (
	grade: Record<string, unknown>,
): boolean =>
	grade.unpublished_change === undefined ||
	grade.result === GradeResult.unpublished;

export const Grade = z
	.strictObject({
		version: z.literal(1),
		scenario: ScenarioName,
		digest: Digest,
		task_id: idOf("task").optional(),
		execution_id: idOf("execution").optional(),
		result: z.enum(GradeResult),
		error: ErrorCodeText.optional(),
		commit: Commit.optional(),
		fail_to_pass: z.record(TestName, TestResult).optional(),
		pass_to_pass: z.record(TestName, TestResult).optional(),
		started_at: Epoch.optional(),
		ended_at: Epoch.optional(),
		unpublished_change: UnpublishedChange.optional(),
	})
	.refine(hasRunWithResult, { message: "without_run" })
	.refine(hasErrorWithLeftOut, { message: "error_without_left_out" })
	.refine(hasIdWithResult, { message: "id_without_execution" })
	.refine(hasUnpublishedChangeWithUnpublished, {
		message: "unpublished_change_without_unpublished",
	});
export type Grade = z.infer<typeof Grade>;

export const AdmissionPatch = {
	empty: "empty",
	reference: "reference",
} as const;
export type AdmissionPatch =
	(typeof AdmissionPatch)[keyof typeof AdmissionPatch];

export const AdmissionResult = {
	admitted: "admitted",
	refused: "refused",
} as const;
export type AdmissionResult =
	(typeof AdmissionResult)[keyof typeof AdmissionResult];

export const AdmissionRun = z.strictObject({
	patch: z.enum(AdmissionPatch),
	fail_to_pass: z.record(TestName, TestResult),
	pass_to_pass: z.record(TestName, TestResult),
});
export type AdmissionRun = z.infer<typeof AdmissionRun>;

export const Admission = z.strictObject({
	version: z.literal(1),
	scenario: ScenarioName,
	digest: Digest,
	result: z.enum(AdmissionResult),
	run: z.array(AdmissionRun),
	error: z.string().optional(),
	position: Commit.optional(),
	image: Digest.optional(),
});
export type Admission = z.infer<typeof Admission>;

const ResourceLimit = z.looseObject({
	cpus: z.number().positive(),
	memory_mb: z.int().positive(),
});

export const DeepsweTask = z.looseObject({
	metadata: z.looseObject({
		task_id: ScenarioName,
		language: z.string().min(1),
		base_commit_hash: CommitStart,
	}),
	environment: ResourceLimit.extend({ docker_image: ImageReference }),
	verifier: z.looseObject({
		timeout_sec: z.number().positive(),
		environment: ResourceLimit,
	}),
});
export type DeepsweTask = z.infer<typeof DeepsweTask>;

export const DeepsweTestList = z.looseObject({
	base_commit: CommitStart,
	f2p_node_ids: z.array(TestName).min(1),
	p2p_node_ids: z.array(TestName),
});
export type DeepsweTestList = z.infer<typeof DeepsweTestList>;

export const Reward = z.looseObject({ reward: z.literal([0, 1]) });
export type Reward = z.infer<typeof Reward>;

export const DeepsweImageFile = z.strictObject({
	version: z.literal(1),
	commit: Commit,
	image: z.record(ScenarioName, Digest),
});
export type DeepsweImageFile = z.infer<typeof DeepsweImageFile>;

export const ArmFormatKind = {
	source: "source",
	record: "record",
} as const;
export type ArmFormatKind = (typeof ArmFormatKind)[keyof typeof ArmFormatKind];

export const SetKind = {
	deepswe: "deepswe",
	directory: "directory",
} as const;
export type SetKind = (typeof SetKind)[keyof typeof SetKind];

export const reservedArmName = "position";
export const MODEL_DIRECTORY_LENGTH_LIMIT = 200;
export const DEFAULT_COST_LIMIT_USD = 999;
const modelDirectoryAlphabet = `${lowerLetter}${digit}.-`;
const modelDirectoryFill = "-";

export const modelDirectoryOf = (model: string): string =>
	[...z.parse(z.string(), model)]
		.map((character) =>
			modelDirectoryAlphabet.includes(character)
				? character
				: modelDirectoryFill,
		)
		.join("");

export const Arm = z.strictObject({
	name: ScenarioName,
	format: z.discriminatedUnion("kind", [
		z.strictObject({ kind: z.literal(ArmFormatKind.source) }),
		z.strictObject({
			kind: z.literal(ArmFormatKind.record),
			path: AbsolutePath,
			digest: z.record(ScenarioName, Digest).optional(),
		}),
	]),
	workflow: z.enum(WorkerKind),
});
export type Arm = z.infer<typeof Arm>;

interface EvaluationShape {
	arm: Arm[];
	model: string[];
}

const hasNoShared = (list: string[]): boolean =>
	new Set(list).size === list.length;

const hasNoSharedArm = (value: EvaluationShape): boolean =>
	hasNoShared(value.arm.map((arm) => arm.name));

const hasNoReservedArm = (value: EvaluationShape): boolean =>
	value.arm.every((arm) => arm.name !== reservedArmName);

const hasNoSharedModelDirectory = (value: EvaluationShape): boolean =>
	hasNoShared(value.model.map(modelDirectoryOf));

const hasShortModelDirectory = (value: EvaluationShape): boolean =>
	value.model.every(
		(model) => modelDirectoryOf(model).length <= MODEL_DIRECTORY_LENGTH_LIMIT,
	);

export const Evaluation = z
	.strictObject({
		version: z.literal(1),
		set: z.discriminatedUnion("kind", [
			z.strictObject({
				kind: z.literal(SetKind.deepswe),
				size: z.int().min(1),
				commit: Commit.optional(),
			}),
			z.strictObject({
				kind: z.literal(SetKind.directory),
				path: AbsolutePath,
			}),
		]),
		arm: z.array(Arm).min(1),
		model: z.array(ModelText).min(1),
		repetition: z.int().min(1),
		cost_limit_usd: z.number().positive().default(DEFAULT_COST_LIMIT_USD),
		concurrency: z.int().min(1).default(1),
	})
	.refine(hasNoSharedArm, { message: "duplicated_arm", path: ["arm"] })
	.refine(hasNoReservedArm, { message: "reserved_arm", path: ["arm"] })
	.refine(hasNoSharedModelDirectory, {
		message: "duplicated_model",
		path: ["model"],
	})
	.refine(hasShortModelDirectory, {
		message: "model_too_long",
		path: ["model"],
	});
export type Evaluation = z.infer<typeof Evaluation>;
