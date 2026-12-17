import { lstat, mkdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import {
	CtrfReport,
	GradeError,
	GradeErrorCode,
	type TestResult,
} from "./contract.ts";
import { lastLineOf, runProgram } from "./program.ts";

export interface VerifierParams {
	image: string;
	patch: string;
	report: string;
}

export interface TestNameList {
	fail_to_pass: string[];
	pass_to_pass: string[];
}

export interface Verdict {
	isPassed: boolean;
	fail_to_pass: Record<string, TestResult>;
	pass_to_pass: Record<string, TestResult>;
}

export type StatusByName = ReadonlyMap<string, TestResult>;

export const VERIFIER_MEMORY = "1g";
export const VERIFIER_LIMIT_SECOND = 1800;
const REPORT_LIMIT_BYTE = 100 * 1024 * 1024;
const OUTPUT_LIMIT_CHARACTER = 64 * 1024;
const reportFile = "ctrf.json";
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
): Verdict => {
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

export const runVerifier = async (
	params: VerifierParams,
): Promise<StatusByName> => {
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
			VERIFIER_MEMORY,
			"--memory-swap",
			VERIFIER_MEMORY,
			"--timeout",
			String(VERIFIER_LIMIT_SECOND),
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
	return readReport(params.report);
};
