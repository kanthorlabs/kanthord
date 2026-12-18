import { copyFile, mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import {
	Admission,
	AdmissionPatch,
	AdmissionResult,
	type AdmissionRun,
	ScenarioError,
	ScenarioErrorCode,
	type TestResult,
} from "./contract.ts";
import {
	decideRewarded,
	runVerifier,
	type TestNameList,
	type VerifierSetting,
} from "./verifier.ts";

export interface AdmissionParams {
	name: string;
	digest: string;
	testList: TestNameList;
	reference: string;
	verifier: string;
	setting: VerifierSetting;
	output: string;
	position?: string;
	image?: string;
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

const resultByTestOf = (run: AdmissionRun): Map<string, string> =>
	new Map(Object.entries({ ...run.fail_to_pass, ...run.pass_to_pass }));

const isUnstable = (
	resultByTestList: Map<string, string>[],
	test: string,
): boolean =>
	new Set(
		resultByTestList.map((resultByTest) => resultByTest.get(test) ?? "missing"),
	).size > 1;

const unstableListOf = (runList: AdmissionRun[]): Breach[] =>
	Object.values(AdmissionPatch).flatMap((patch) => {
		const resultByTestList = runList
			.filter((run) => run.patch === patch)
			.map(resultByTestOf);
		return [...(resultByTestList[0]?.keys() ?? [])]
			.filter((test) => isUnstable(resultByTestList, test))
			.map((test) => ({ test, reason: AdmissionReason.unstable }));
	});

export const reasonByTestOf = (
	runList: AdmissionRun[],
): Record<string, string[]> => {
	const reasonSetByTest = new Map<string, Set<string>>();
	for (const breach of [
		...runList.flatMap(breachListOfRun),
		...unstableListOf(runList),
	]) {
		const reasonSet = reasonSetByTest.get(breach.test) ?? new Set();
		reasonSetByTest.set(breach.test, reasonSet.add(breach.reason));
	}
	return Object.fromEntries(
		[...reasonSetByTest].map(([test, reasonSet]) => [test, [...reasonSet]]),
	);
};

export const admit = async (params: AdmissionParams): Promise<Admission> => {
	const directory = join(params.output, admissionDirectory);
	await mkdir(directory, { recursive: true });
	const patchByKind: Record<AdmissionPatch, string> = {
		empty: join(directory, "empty.patch"),
		reference: join(directory, referenceFile),
	};
	await writeFile(patchByKind.empty, "");
	await copyFile(params.reference, patchByKind.reference);
	const runList: AdmissionRun[] = [];
	for (const [position, patch] of patchOrder.entries()) {
		const report = await runVerifier({
			image: params.verifier,
			patch: patchByKind[patch],
			report: join(directory, String(position + 1), "report"),
			setting: params.setting,
		});
		const decided = decideRewarded(params.testList, {
			report,
			isRewarded: params.setting.isRewarded,
		});
		runList.push({
			patch,
			fail_to_pass: decided.fail_to_pass,
			pass_to_pass: decided.pass_to_pass,
		});
	}
	const reasonByTest = reasonByTestOf(runList);
	const isRefused = Object.keys(reasonByTest).length > 0;
	const admission = Admission.parse({
		version: 1,
		scenario: params.name,
		digest: params.digest,
		result: isRefused ? AdmissionResult.refused : AdmissionResult.admitted,
		run: runList,
		...(isRefused ? { error: ScenarioErrorCode.admissionRefused } : {}),
		position: params.position,
		image: params.image,
	});
	await writeFile(
		join(params.output, admissionFile),
		`${JSON.stringify(admission, null, "\t")}\n`,
	);
	return admission;
};

export const requireAdmitted = (admission: Admission): Admission => {
	const input = z.parse(z.custom<Admission>(), admission);
	if (input.result !== AdmissionResult.refused) {
		return input;
	}
	const reasonByTest = reasonByTestOf(input.run);
	throw new ScenarioError(ScenarioErrorCode.admissionRefused, {
		detail: { test: Object.keys(reasonByTest), reason: reasonByTest },
	});
};
