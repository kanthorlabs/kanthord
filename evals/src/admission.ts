import { copyFile, mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
	Admission,
	AdmissionPatch,
	AdmissionResult,
	type AdmissionRun,
	ScenarioError,
	ScenarioErrorCode,
	type TestResult,
} from "./contract.ts";
import type { ScenarioImage } from "./image.ts";
import type { ScenarioDirectory } from "./scenario-file.ts";
import { decide, runVerifier } from "./verifier.ts";

export interface AdmissionParams {
	scenario: ScenarioDirectory;
	image: ScenarioImage;
	output: string;
}

interface Breach {
	test: string;
	reason: string;
}

export const AdmissionReason = {
	passedWithoutChange: "passed_without_change",
	failedWithoutChange: "failed_without_change",
	failedWithReference: "failed_with_reference",
	unstable: "unstable",
} as const;

const runCount = 3;
const admissionDirectory = "admission";
const admissionFile = "admission.json";
const referenceFile = "reference.patch";
const patchOrder: AdmissionPatch[] = [
	...Array<AdmissionPatch>(runCount).fill(AdmissionPatch.empty),
	...Array<AdmissionPatch>(runCount).fill(AdmissionPatch.reference),
];

const failToPassReasonOf = (patch: AdmissionPatch): string =>
	patch === AdmissionPatch.empty
		? AdmissionReason.passedWithoutChange
		: AdmissionReason.failedWithReference;

const passToPassReasonOf = (patch: AdmissionPatch): string =>
	patch === AdmissionPatch.empty
		? AdmissionReason.failedWithoutChange
		: AdmissionReason.failedWithReference;

const expectedFailToPassOf = (patch: AdmissionPatch): TestResult =>
	patch === AdmissionPatch.empty ? "failed" : "passed";

const breachListOfRun = (run: AdmissionRun): Breach[] => [
	...Object.entries(run.fail_to_pass)
		.filter(([, result]) => result !== expectedFailToPassOf(run.patch))
		.map(([test]) => ({ test, reason: failToPassReasonOf(run.patch) })),
	...Object.entries(run.pass_to_pass)
		.filter(([, result]) => result !== "passed")
		.map(([test]) => ({ test, reason: passToPassReasonOf(run.patch) })),
];

const resultListOf = (runList: AdmissionRun[], test: string): string[] =>
	runList.map(
		(run) => run.fail_to_pass[test] ?? run.pass_to_pass[test] ?? "missing",
	);

const unstableListOf = (runList: AdmissionRun[]): Breach[] =>
	Object.values(AdmissionPatch).flatMap((patch) => {
		const patchRunList = runList.filter((run) => run.patch === patch);
		const testList = Object.keys({
			...patchRunList[0]?.fail_to_pass,
			...patchRunList[0]?.pass_to_pass,
		});
		return testList
			.filter((test) => new Set(resultListOf(patchRunList, test)).size > 1)
			.map((test) => ({ test, reason: AdmissionReason.unstable }));
	});

export const reasonByTestOf = (
	runList: AdmissionRun[],
): Record<string, string[]> => {
	const reasonByTest: Record<string, string[]> = {};
	for (const breach of [
		...runList.flatMap(breachListOfRun),
		...unstableListOf(runList),
	]) {
		const reasonList = reasonByTest[breach.test] ?? [];
		reasonByTest[breach.test] = [...new Set([...reasonList, breach.reason])];
	}
	return reasonByTest;
};

export const admit = async (params: AdmissionParams): Promise<Admission> => {
	const scenario = params.scenario;
	const directory = join(params.output, admissionDirectory);
	await mkdir(directory, { recursive: true });
	const patchByKind: Record<AdmissionPatch, string> = {
		empty: join(directory, "empty.patch"),
		reference: join(directory, referenceFile),
	};
	await writeFile(patchByKind.empty, "");
	await copyFile(join(scenario.path, referenceFile), patchByKind.reference);
	const runList: AdmissionRun[] = [];
	for (const [position, patch] of patchOrder.entries()) {
		const statusByName = await runVerifier({
			image: params.image.verifier,
			patch: patchByKind[patch],
			report: join(directory, String(position + 1), "report"),
		});
		const verdict = decide(scenario.scenario, statusByName);
		runList.push({
			patch,
			fail_to_pass: verdict.fail_to_pass,
			pass_to_pass: verdict.pass_to_pass,
		});
	}
	const reasonByTest = reasonByTestOf(runList);
	const testList = Object.keys(reasonByTest);
	const isRefused = testList.length > 0;
	const admission = Admission.parse({
		version: 1,
		scenario: scenario.name,
		digest: scenario.digest,
		result: isRefused ? AdmissionResult.refused : AdmissionResult.admitted,
		run: runList,
		...(isRefused ? { error: ScenarioErrorCode.admissionRefused } : {}),
	});
	await writeFile(
		join(params.output, admissionFile),
		`${JSON.stringify(admission, null, "\t")}\n`,
	);
	if (isRefused) {
		throw new ScenarioError(ScenarioErrorCode.admissionRefused, {
			detail: { test: testList, reason: reasonByTest },
		});
	}
	return admission;
};
