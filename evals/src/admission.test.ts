import assert from "node:assert/strict";
import { test } from "node:test";
import { AdmissionReason, reasonByTestOf } from "./admission.ts";
import type { AdmissionRun } from "./contract.ts";

const emptyRun: AdmissionRun = {
	patch: "empty",
	fail_to_pass: { "adds each number": "failed" },
	pass_to_pass: { "keeps the old sum": "passed" },
};

const referenceRun: AdmissionRun = {
	patch: "reference",
	fail_to_pass: { "adds each number": "passed" },
	pass_to_pass: { "keeps the old sum": "passed" },
};

test("happy case: six runs that keep the rule of each patch break no rule", () => {
	assert.deepEqual(
		reasonByTestOf([
			emptyRun,
			emptyRun,
			emptyRun,
			referenceRun,
			referenceRun,
			referenceRun,
		]),
		{},
	);
});

test("edge case: a test whose status changes between three runs of one patch is named, with each rule that it broke", () => {
	const changedRun: AdmissionRun = {
		...referenceRun,
		pass_to_pass: { "keeps the old sum": "failed" },
	};
	assert.deepEqual(
		reasonByTestOf([
			emptyRun,
			emptyRun,
			emptyRun,
			referenceRun,
			changedRun,
			referenceRun,
		]),
		{
			"keeps the old sum": [
				AdmissionReason.failedWithReference,
				AdmissionReason.unstable,
			],
		},
	);
});
