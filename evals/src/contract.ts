import { KanthordError } from "@kanthord/contracts/src/error.ts";
import {
	digit,
	hasControlCharacter,
	hasWhitespace,
	isEvery,
	lowerLetter,
} from "@kanthord/contracts/src/text.ts";
import { Commit } from "@kanthord/contracts/src/v1/agent.ts";
import { Epoch } from "@kanthord/contracts/src/v1/execution.ts";
import { idOf } from "@kanthord/contracts/src/v1/id.ts";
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
} as const;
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
} as const;
export type GradeResult = (typeof GradeResult)[keyof typeof GradeResult];

const runKeyList = [
	"commit",
	"fail_to_pass",
	"pass_to_pass",
	"started_at",
	"ended_at",
] as const;

const hasRunWithResult = (grade: Record<string, unknown>): boolean => {
	const isRun = grade.result !== GradeResult.unpublished;
	return runKeyList.every((key) => (grade[key] !== undefined) === isRun);
};

export const Grade = z
	.strictObject({
		version: z.literal(1),
		scenario: ScenarioName,
		digest: Digest,
		task_id: idOf("task"),
		execution_id: idOf("execution"),
		result: z.enum(GradeResult),
		commit: Commit.optional(),
		fail_to_pass: z.record(TestName, TestResult).optional(),
		pass_to_pass: z.record(TestName, TestResult).optional(),
		started_at: Epoch.optional(),
		ended_at: Epoch.optional(),
	})
	.refine(hasRunWithResult, { message: "without_run" });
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
