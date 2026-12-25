import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { runStaticCheck } from "./support/repository.ts";

const workflow = ".github/workflows/check.yml";

const ourText = readFileSync(
	resolve(import.meta.dirname, "..", workflow),
	"utf8",
);

const commitId = "3d3c42e5aac5ba805825da76410c181273ba90b1";

const writeWorkflow = (stepList: string[]) =>
	[
		"name: case",
		"on: push",
		"permissions:",
		"  contents: read",
		"jobs:",
		"  case:",
		"    runs-on: ubuntu-24.04",
		"    steps:",
		...stepList,
		"",
	].join("\n");

const listPlace = (output: string) =>
	output
		.split("\n")
		.filter((line) => line.includes(": ci: "))
		.map((line) => line.split(": ci: ")[0])
		.sort();

test("accepts our workflow", () => {
	const result = runStaticCheck({ [workflow]: ourText });
	assert.equal(result.status, 0, result.output);
});

test("edge: refuses an action pinned to a tag and a workflow without permissions", () => {
	const result = runStaticCheck({
		".github/workflows/tag.yml": writeWorkflow([
			"      - uses: actions/checkout@v5",
		]),
		".github/workflows/open.yaml": ourText.replace("permissions:", "env:"),
	});
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(
		listPlace(result.output),
		[".github/workflows/open.yaml", ".github/workflows/tag.yml:9"],
		result.output,
	);
});

test("edge: refuses every other form that does not name a full commit id", () => {
	const stepList = [
		"      - uses: actions/checkout@main",
		`      - uses: actions/checkout@${commitId.slice(0, 7)}`,
		"      - uses: actions/checkout",
		"      - uses: docker://alpine:3.22",
		'      - "uses": actions/checkout@v5',
		"      - { uses: actions/checkout@v5 }",
		`      - uses: actions/checkout@v5 # ${commitId}`,
		"      - uses:",
		`          actions/checkout@${commitId}`,
	];
	const result = runStaticCheck({ [workflow]: writeWorkflow(stepList) });
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(
		listPlace(result.output),
		[9, 10, 11, 12, 13, 14, 15, 16].map((line) => `${workflow}:${line}`).sort(),
		result.output,
	);
});

test("edge: refuses permissions that only a job has", () => {
	const text = writeWorkflow([]).replace(
		"permissions:\n  contents: read\njobs:\n  case:\n",
		"jobs:\n  case:\n    permissions:\n      contents: read\n",
	);
	const result = runStaticCheck({ [workflow]: text });
	assert.equal(result.status, 1, result.output);
	assert.deepEqual(listPlace(result.output), [workflow], result.output);
});

test("edge: accepts a local action, a quoted pin and a line in a comment", () => {
	const result = runStaticCheck({
		[workflow]: writeWorkflow([
			"      - uses: ./.github/actions/setup",
			`      - uses: "actions/checkout@${commitId}" # v5`,
			"      # uses: actions/checkout@v5",
			`      - name: Set up`,
			`        uses: actions/setup-node@${commitId}`,
		]),
	});
	assert.equal(result.status, 0, result.output);
});
