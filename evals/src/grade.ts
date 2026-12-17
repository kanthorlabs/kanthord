import { readdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { Grade, GradeError, GradeErrorCode, GradeResult } from "./contract.ts";
import type { Started } from "./execution.ts";
import { git } from "./git.ts";
import type { Prepared } from "./prepare.ts";
import { branchListOf, tipOf } from "./remote.ts";
import { decideRewarded, runVerifier } from "./verifier.ts";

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

interface VerifyStep {
	base: Base;
	branch: string;
}

const gradeFile = "grade.json";
const patchFile = "change.patch";
const bundleFile = "change.bundle";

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

const verify = async (
	step: VerifyStep,
	params: GradeParams,
): Promise<Grade> => {
	const remote = remoteOf(params.directory);
	const prepared = params.prepared;
	const commit = await tipOf(remote, step.branch);
	const patch = join(params.directory, patchFile);
	await git([
		"-C",
		await copyOf(params.directory),
		"diff",
		"--binary",
		"--no-ext-diff",
		"--no-textconv",
		`--output=${patch}`,
		prepared.position,
		commit,
	]);
	const startedAt = Date.now();
	const report = await runVerifier({
		image: prepared.image.verifier,
		patch,
		report: join(params.directory, "report"),
		setting: prepared.verifier,
	});
	const endedAt = Date.now();
	const decided = decideRewarded(prepared.testList, {
		report,
		isRewarded: prepared.verifier.isRewarded,
	});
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

const cleanUp = async (
	branch: string | undefined,
	params: GradeParams,
): Promise<void> => {
	const remote = remoteOf(params.directory);
	if (branch !== undefined) {
		await git([
			"-C",
			remote,
			"bundle",
			"create",
			"--quiet",
			join(params.directory, bundleFile),
			branch,
			`^${params.prepared.position}`,
		]);
	}
	await rm(remote, { recursive: true, force: true });
	await rm(copyDirectoryOf(params.directory), {
		recursive: true,
		force: true,
	});
};

export const grade = async (params: GradeParams): Promise<Grade> => {
	const prepared = params.prepared;
	const branchList = await branchListOf(remoteOf(params.directory));
	if (branchList.length > 1) {
		throw new GradeError(GradeErrorCode.branchAmbiguous, {
			detail: { branch: branchList },
		});
	}
	const base: Base = {
		version: 1,
		scenario: prepared.name,
		digest: prepared.digest,
		task_id: params.started.taskId,
		execution_id: params.started.executionId,
	};
	const branch = branchList[0];
	const value =
		branch === undefined
			? Grade.parse({ ...base, result: GradeResult.unpublished })
			: await verify({ base, branch }, params);
	await writeFile(
		join(params.directory, gradeFile),
		`${JSON.stringify(value, null, "\t")}\n`,
	);
	await cleanUp(branch, params);
	return value;
};
