import { lstat, mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import {
	CtrfReport,
	GradeError,
	GradeErrorCode,
	Reward,
	type TestResult,
} from "./contract.ts";
import { lastLineOf, runProgram } from "./program.ts";

export interface VerifierSetting {
	memoryMegabyte: number;
	cpu: number | undefined;
	limitSecond: number;
	isRewarded: boolean;
}

export interface VerifierParams {
	image: string;
	patch: string;
	report: string;
	setting: VerifierSetting;
}

export interface VerifierReport {
	statusByName: StatusByName;
	reward: number | undefined;
}

export interface TestNameList {
	fail_to_pass: string[];
	pass_to_pass: string[];
}

export interface Decided {
	isPassed: boolean;
	fail_to_pass: Record<string, TestResult>;
	pass_to_pass: Record<string, TestResult>;
}

export type StatusByName = ReadonlyMap<string, TestResult>;

export interface RewardedParams {
	report: VerifierReport;
	isRewarded: boolean;
}

export const VERIFIER_MEMORY_MEGABYTE = 1024;
export const VERIFIER_LIMIT_SECOND = 1800;
export const defaultVerifierSetting: VerifierSetting = {
	memoryMegabyte: VERIFIER_MEMORY_MEGABYTE,
	cpu: undefined,
	limitSecond: VERIFIER_LIMIT_SECOND,
	isRewarded: false,
};
const REPORT_LIMIT_BYTE = 100 * 1024 * 1024;
const OUTPUT_LIMIT_CHARACTER = 64 * 1024;
const reportFile = "ctrf.json";
const rewardFile = "reward.json";
const unstartedStatus = 125;
const passedStatus = "passed";

const isRegularFile = async (path: string): Promise<boolean> => {
	try {
		const stat = await lstat(path);
		return stat.isFile() && stat.size <= REPORT_LIMIT_BYTE;
	} catch {
		return false;
	}
};

const parseReport = (text: string): CtrfReport | undefined => {
	try {
		return CtrfReport.safeParse(JSON.parse(text)).data;
	} catch {
		return undefined;
	}
};

const readReward = async (directory: string): Promise<number | undefined> => {
	const path = join(directory, rewardFile);
	if (!(await isRegularFile(path))) {
		return undefined;
	}
	try {
		return Reward.safeParse(JSON.parse(await readFile(path, "utf8"))).data
			?.reward;
	} catch {
		return undefined;
	}
};

export const readReport = async (directory: string): Promise<StatusByName> => {
	const path = join(directory, reportFile);
	const statusByName = new Map<string, TestResult>();
	if (!(await isRegularFile(path))) {
		return statusByName;
	}
	const report = parseReport(await readFile(path, "utf8"));
	for (const item of report?.results.tests ?? []) {
		const result = item.status === passedStatus ? "passed" : "failed";
		const isOpen = statusByName.get(item.name) !== "failed";
		if (isOpen) {
			statusByName.set(item.name, result);
		}
	}
	return statusByName;
};

const resultMapOf = (
	nameList: string[],
	statusByName: StatusByName,
): Record<string, TestResult> =>
	Object.fromEntries(
		nameList.map((name) => [
			name,
			statusByName.get(name) === passedStatus ? "passed" : "failed",
		]),
	);

export const decide = (
	list: TestNameList,
	statusByName: StatusByName,
): Decided => {
	const failToPass = resultMapOf(list.fail_to_pass, statusByName);
	const passToPass = resultMapOf(list.pass_to_pass, statusByName);
	return {
		isPassed: [
			...Object.values(failToPass),
			...Object.values(passToPass),
		].every((result) => result === passedStatus),
		fail_to_pass: failToPass,
		pass_to_pass: passToPass,
	};
};

export const decideRewarded = (
	list: TestNameList,
	params: RewardedParams,
): Decided => {
	const decided = decide(list, params.report.statusByName);
	if (!params.isRewarded) {
		return decided;
	}
	const reward = params.report.reward;
	if (reward === undefined) {
		throw new GradeError(GradeErrorCode.rewardMissing);
	}
	if ((reward === 1) !== decided.isPassed) {
		throw new GradeError(GradeErrorCode.rewardMismatch, {
			detail: { reward, result: decided.isPassed ? "passed" : "failed" },
		});
	}
	return decided;
};

export const runVerifier = async (
	params: VerifierParams,
): Promise<VerifierReport> => {
	const setting = params.setting;
	const memory = `${setting.memoryMegabyte}m`;
	await mkdir(params.report, { recursive: true });
	const ran = await runProgram(
		"podman",
		[
			"run",
			"--rm",
			"--pull=never",
			"--network",
			"none",
			"--http-proxy=false",
			"--memory",
			memory,
			"--memory-swap",
			memory,
			...(setting.cpu === undefined ? [] : ["--cpus", String(setting.cpu)]),
			"--timeout",
			String(Math.ceil(setting.limitSecond)),
			"--mount",
			`type=bind,source=${params.patch},target=/change.patch,readonly=true`,
			"--mount",
			`type=bind,source=${params.report},target=/report`,
			params.image,
		],
		{ outputLimit: OUTPUT_LIMIT_CHARACTER },
	);
	if (ran.status === unstartedStatus) {
		throw new GradeError(GradeErrorCode.verifierUnavailable, {
			detail: { reason: lastLineOf(ran.stderr) },
		});
	}
	return {
		statusByName: await readReport(params.report),
		reward: setting.isRewarded ? await readReward(params.report) : undefined,
	};
};
