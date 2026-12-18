import { readdir, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import {
	Grade,
	GradeError,
	GradeErrorCode,
	GradeResult,
	UnpublishedChange,
	UnpublishedChangeResult,
} from "./contract.ts";
import type { Started } from "./execution.ts";
import { git } from "./git.ts";
import type { Prepared } from "./prepare.ts";
import { branchListOf, tipOf } from "./remote.ts";
import { type Decided, decideRewarded, runVerifier } from "./verifier.ts";

export interface GradeParams {
	prepared: Prepared;
	started: Started;
	directory: string;
}

interface Base {
	version: 1;
	scenario: string;
	digest: string;
	task_id: string;
	execution_id: string;
}

interface CleanParams {
	prepared: Prepared;
	directory: string;
}

export interface LeftOutParams {
	prepared: Prepared;
	started: Started | undefined;
	directory: string;
	error: string;
}

interface VerifyStep {
	base: Base;
	branch: string;
}

const gradeFile = "grade.json";
const patchFile = "change.patch";
const bundleFile = "change.bundle";
const unpublishedBundleFile = "unpublished-change.bundle";
const bundleHeadRef = "refs/kanthord/head";
const unpublishedRef = "refs/kanthord/unpublished-change";

const copySuffix = ".git";

const remoteOf = (directory: string): string => join(directory, "remote.git");

const copyDirectoryOf = (directory: string): string =>
	join(directory, "client", "repository");

const copyOf = async (directory: string): Promise<string> => {
	const nameList = (await readdir(copyDirectoryOf(directory))).filter((name) =>
		name.endsWith(copySuffix),
	);
	if (nameList.length !== 1) {
		throw new Error(
			`the execution holds ${nameList.length} repository copies, and one was expected`,
		);
	}
	return join(copyDirectoryOf(directory), nameList[0] ?? "");
};

const writePatch = async (commit: string, params: GradeParams) => {
	await git([
		"-C",
		await copyOf(params.directory),
		"diff",
		"--binary",
		"--no-ext-diff",
		"--no-textconv",
		`--output=${join(params.directory, patchFile)}`,
		params.prepared.position,
		commit,
	]);
};

const decidedOf = async (params: GradeParams): Promise<Decided> => {
	const prepared = params.prepared;
	const report = await runVerifier({
		image: prepared.image.verifier,
		patch: join(params.directory, patchFile),
		report: join(params.directory, "report"),
		setting: prepared.verifier,
	});
	return decideRewarded(prepared.testList, {
		report,
		isRewarded: prepared.verifier.isRewarded,
	});
};

const verify = async (
	step: VerifyStep,
	params: GradeParams,
): Promise<Grade> => {
	const commit = await tipOf(remoteOf(params.directory), step.branch);
	await writePatch(commit, params);
	const startedAt = Date.now();
	const decided = await decidedOf(params);
	const endedAt = Date.now();
	return Grade.parse({
		...step.base,
		result: decided.isPassed ? GradeResult.passed : GradeResult.failed,
		commit,
		fail_to_pass: decided.fail_to_pass,
		pass_to_pass: decided.pass_to_pass,
		started_at: startedAt,
		ended_at: endedAt,
	});
};

const unpublishedBundleOf = (params: GradeParams): string =>
	join(
		params.directory,
		"client",
		"execution",
		params.started.executionId,
		unpublishedBundleFile,
	);

const changeErrorCodeList: string[] = [
	GradeErrorCode.verifierUnavailable,
	GradeErrorCode.rewardMissing,
	GradeErrorCode.rewardMismatch,
];

const changeErrorCodeOf = (error: unknown): string => {
	if (error instanceof GradeError && changeErrorCodeList.includes(error.code)) {
		return error.code;
	}
	throw error;
};

const fetchUnpublished = async (params: GradeParams): Promise<string> => {
	const copy = await copyOf(params.directory);
	await git([
		"-C",
		copy,
		"fetch",
		"--quiet",
		"--no-tags",
		unpublishedBundleOf(params),
		`+${bundleHeadRef}:${unpublishedRef}`,
	]);
	return (
		await git([
			"-C",
			copy,
			"rev-parse",
			"--verify",
			`${unpublishedRef}^{commit}`,
		])
	).trim();
};

const unpublishedChangeOf = async (
	params: GradeParams,
): Promise<UnpublishedChange> => {
	const commit = await fetchUnpublished(params);
	await writePatch(commit, params);
	const startedAt = Date.now();
	return decidedOf(params).then(
		(decided) =>
			UnpublishedChange.parse({
				result: decided.isPassed
					? UnpublishedChangeResult.passed
					: UnpublishedChangeResult.failed,
				commit,
				fail_to_pass: decided.fail_to_pass,
				pass_to_pass: decided.pass_to_pass,
				started_at: startedAt,
				ended_at: Date.now(),
			}),
		(error: unknown) =>
			UnpublishedChange.parse({
				result: UnpublishedChangeResult.error,
				commit,
				error: changeErrorCodeOf(error),
				started_at: startedAt,
				ended_at: Date.now(),
			}),
	);
};

const gradeUnpublished = async (
	base: Base,
	params: GradeParams,
): Promise<Grade> => {
	const isKept = await stat(unpublishedBundleOf(params)).then(
		(found) => found.isFile(),
		() => false,
	);
	if (!isKept) {
		return Grade.parse({ ...base, result: GradeResult.unpublished });
	}
	return Grade.parse({
		...base,
		result: GradeResult.unpublished,
		unpublished_change: await unpublishedChangeOf(params),
	});
};

const cleanUp = async (
	branchList: string[],
	params: CleanParams,
): Promise<void> => {
	const remote = remoteOf(params.directory);
	if (branchList.length > 0) {
		await git([
			"-C",
			remote,
			"bundle",
			"create",
			"--quiet",
			join(params.directory, bundleFile),
			...branchList,
			`^${params.prepared.position}`,
		]);
	}
	await rm(remote, { recursive: true, force: true });
	await rm(copyDirectoryOf(params.directory), {
		recursive: true,
		force: true,
	});
};

const writeGrade = async (directory: string, value: Grade): Promise<Grade> => {
	await writeFile(
		join(directory, gradeFile),
		`${JSON.stringify(value, null, "\t")}\n`,
	);
	return value;
};

const leftOutCodeList: string[] = [
	GradeErrorCode.rewardMissing,
	GradeErrorCode.rewardMismatch,
];

const leftOutCodeOf = (error: unknown): string => {
	if (error instanceof GradeError && leftOutCodeList.includes(error.code)) {
		return error.code;
	}
	throw error;
};

export const gradeLeftOut = async (params: LeftOutParams): Promise<Grade> => {
	const input = z.parse(z.custom<LeftOutParams>(), params);
	const value = Grade.parse({
		version: 1,
		scenario: input.prepared.name,
		digest: input.prepared.digest,
		task_id: input.started?.taskId,
		execution_id: input.started?.executionId,
		result: GradeResult.leftOut,
		error: input.error,
	});
	await writeGrade(input.directory, value);
	await cleanUp([], input);
	return value;
};

export const grade = async (params: GradeParams): Promise<Grade> => {
	const prepared = params.prepared;
	const branchList = await branchListOf(remoteOf(params.directory));
	const base: Base = {
		version: 1,
		scenario: prepared.name,
		digest: prepared.digest,
		task_id: params.started.taskId,
		execution_id: params.started.executionId,
	};
	if (branchList.length > 1) {
		const value = Grade.parse({
			...base,
			result: GradeResult.leftOut,
			error: GradeErrorCode.branchAmbiguous,
		});
		await writeGrade(params.directory, value);
		await cleanUp(branchList, params);
		return value;
	}
	const branch = branchList[0];
	const value =
		branch === undefined
			? await gradeUnpublished(base, params)
			: await verify({ base, branch }, params).catch((error: unknown) =>
					Grade.parse({
						...base,
						result: GradeResult.leftOut,
						error: leftOutCodeOf(error),
					}),
				);
	await writeGrade(params.directory, value);
	await cleanUp(branchList, params);
	return value;
};
