import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
	accept,
	assertImport,
	caseOf,
	gate,
	happyTitle,
	indent,
	lineListOf,
	listOf,
	listPath,
	refusalListOf,
	refuseEach,
	testImport,
	testSourceOf,
} from "./support/gate.ts";

const titleReason =
	"A test title is a string that starts with `happy case: ` or `edge case: `";
const firstTestReason = "The first test of a suite is its happy case";
const oneHappyCaseReason = "A suite has one happy case";
const placeReason =
	"A test is declared at the top level of a file or of a `describe`";
const importReason = "An E2E test imports nothing from outside `e2e/`";
const mockReason = "An E2E test does not use `mock` of `node:test`";
const edgeTitle = '"edge case: one is not two"';

const answerTestOf = (...importList: string[]): string =>
	lineListOf(
		assertImport,
		testImport,
		...importList,
		"",
		'test("happy case: the answer is 42", () => {',
		"\tassert.equal(answer, 42);",
		"});",
	);

const dynamicOf = (specifier: string, ...lineList: string[]): string =>
	testSourceOf(
		...lineList,
		'test("happy case: the answer is 42", async () => {',
		`\tconst { answer } = await import(${specifier});`,
		"\tassert.equal(answer, 42);",
		"});",
	);

const readOf = (source: string): string =>
	`\tconst read = ${source}.fn(() => 42);`;

const mockTestOf = (name: string, read: string | string[]): string =>
	lineListOf(
		assertImport,
		`import { ${name} } from "node:test";`,
		"",
		'test("happy case: the answer is 42", (context) => {',
		...(typeof read === "string" ? [readOf(read)] : read),
		"\tassert.equal(read(), 42, context.name);",
		"});",
	);

const importOf = (clause: string): string[] => [
	assertImport,
	`import ${clause} from "node:test";`,
	"",
];

describe("test below E2E", { concurrency: true }, () => {
	const unitTest = lineListOf(
		assertImport,
		'import { mock, test } from "node:test";',
		'import { answer } from "./answer.ts";',
		"",
		'test("happy case: the answer is 42", () => {',
		"\tconst read = mock.fn(() => answer);",
		"\tassert.equal(read(), 42);",
		"});",
	);
	const reason = "No program shows the answer.";

	test("happy case: accepts a unit test outside e2e that the list holds, and runs it", async () => {
		const result = await gate({
			"src/answer.test.ts": unitTest,
			[listPath]: listOf([
				{ path: "src/answer.test.ts", kind: "unit", reason },
			]),
		});
		accept(result);
		assert.match(result.output, /pass 2/);
	});

	test("edge case: refuses each test file and each entry that breaks a rule", async () => {
		const staleList = listOf([
			{ path: "src/gone.test.ts", kind: "unit", reason },
			{ path: "e2e/answer.test.ts", kind: "integration", reason },
		]);
		const malformedList = listOf([
			{ path: "src/answer.test.ts", kind: "unit", reason: " " },
			{ path: "src/other.test.ts", kind: "e2e", reason },
		]);
		await Promise.all([
			refuseEach([
				{
					path: "src/answer.test.ts",
					source: unitTest,
					reason: 'a test file lives in "e2e/"',
				},
				{
					path: "src/test-helper.ts",
					source: "export const helper = 1;\n",
					reason: "the test runner runs this file",
				},
				{
					path: "test/helper.ts",
					source: "export const helper = 1;\n",
					reason: "the test runner runs this file",
				},
				{
					path: listPath,
					source: staleList,
					reason: '"src/gone.test.ts" is not a test file outside "e2e/"',
				},
				{
					path: listPath,
					source: staleList,
					reason: '"e2e/answer.test.ts" is not a test file outside "e2e/"',
				},
			]),
			refuseEach(
				[
					{ path: listPath, source: malformedList, reason: '"0.reason"' },
					{ path: listPath, source: malformedList, reason: '"1.kind"' },
				],
				{ "src/answer.test.ts": unitTest, "src/other.test.ts": unitTest },
			),
		]);
	});
});

describe("E2E boundary", { concurrency: true }, () => {
	const fake = 'export const answer = "fake";\n';

	test("happy case: accepts an E2E test that imports a fake from inside e2e", async () => {
		const source = lineListOf(
			assertImport,
			testImport,
			'import { answer } from "./fake/platform.ts";',
			"",
			'test("happy case: the platform is a fake", () => {',
			'\tassert.equal(answer, "fake");',
			"});",
		);
		const result = await gate({
			"e2e/fake/platform.ts": fake,
			"e2e/platform.test.ts": source,
			"e2e/deep/platform.test.ts": source.replace("./fake", "../fake"),
		});
		accept(result);
		assert.match(result.output, /pass 3/);
	});

	test("edge case: refuses each import from outside e2e", async () => {
		await refuseEach(
			refusalListOf(importReason, {
				"e2e/parent.test.ts": answerTestOf(
					'import { answer } from "../src/answer.ts";',
				),
				"e2e/deep/grandparent.test.ts": answerTestOf(
					'import { answer } from "../../src/answer.ts";',
				),
				"e2e/deep/detour.test.ts": answerTestOf(
					'import { answer } from "../fake/../../src/answer.ts";',
				),
				"e2e/root.test.ts": answerTestOf(
					'import { answer } from "/src/answer.ts";',
				),
				"e2e/subpath.test.ts": answerTestOf(
					'import { answer } from "#src/answer.ts";',
				),
				"e2e/type.test.ts": lineListOf(
					assertImport,
					testImport,
					'import type { answer } from "../src/answer.ts";',
					"",
					'test("happy case: the answer is 42", () => {',
					"\tconst value: typeof answer = 42;",
					"\tassert.equal(value, 42);",
					"});",
				),
				"e2e/dynamic.test.ts": dynamicOf('"../src/answer.ts"'),
				"e2e/computed.test.ts": dynamicOf(
					"path",
					'const path = ["..", "src", "answer.ts"].join("/");',
					"",
				),
				"e2e/fake/platform.ts":
					'export { answer } from "../../src/answer.ts";\n',
			}),
		);
	});

	test("edge case: refuses each use of mock", async () => {
		await refuseEach(
			refusalListOf(mockReason, {
				"e2e/named.test.ts": mockTestOf("mock, test", "mock"),
				"e2e/alias.test.ts": mockTestOf("mock as spy, test", "spy"),
				"e2e/context.test.ts": mockTestOf("test", "context.mock"),
				"e2e/member.test.ts": mockTestOf("test", "test.mock"),
				"e2e/computed.test.ts": mockTestOf("test", 'context["mock"]'),
				"e2e/destructured.test.ts": mockTestOf("test", [
					"\tconst { mock } = context;",
					readOf("mock"),
				]),
				"e2e/renamed.test.ts": mockTestOf("test", [
					"\tconst { mock: spy } = context;",
					readOf("spy"),
				]),
			}),
		);
	});
});

describe("happy case first", { concurrency: true }, () => {
	test("happy case: accepts a file and a suite that start with their happy case", async () => {
		const result = await gate({
			"e2e/extra.test.ts": lineListOf(
				assertImport,
				'import { describe, it, test } from "node:test";',
				"",
				...caseOf("test", happyTitle),
				"",
				...caseOf("test", edgeTitle),
				"",
				'describe("suite", () => {',
				...indent(caseOf("it", happyTitle)),
				"",
				...indent(caseOf("test.skip", edgeTitle)),
				"",
				'\tdescribe("inner suite", () => {',
				...indent(indent(caseOf("test", happyTitle))),
				"\t});",
				"});",
			),
		});
		accept(result);
		assert.match(result.output, /pass 5/);
		assert.match(result.output, /skipped 1/);
	});

	test("edge case: refuses each title and each order that breaks a rule", async () => {
		await refuseEach([
			{
				path: "e2e/no-prefix.test.ts",
				source: testSourceOf(...caseOf("test", '"one is one"')),
				reason: titleReason,
			},
			{
				path: "e2e/no-description.test.ts",
				source: testSourceOf(...caseOf("test", '"happy case: "')),
				reason: titleReason,
			},
			{
				path: "e2e/template.test.ts",
				source: testSourceOf(
					'const name = "one";',
					"",
					...caseOf("test", "`happy case: $".concat("{name} is one`")),
				),
				reason: titleReason,
			},
			{
				path: "e2e/alias.test.ts",
				source: lineListOf(
					...importOf("{ test as check }"),
					...caseOf("check", '"one is one"'),
				),
				reason: titleReason,
			},
			{
				path: "e2e/default.test.ts",
				source: lineListOf(
					...importOf("check"),
					...caseOf("check", '"one is one"'),
				),
				reason: titleReason,
			},
			{
				path: "e2e/namespace.test.ts",
				source: lineListOf(
					...importOf("* as runner"),
					...caseOf("runner.it", '"one is one"'),
				),
				reason: titleReason,
			},
			{
				path: "e2e/skip.test.ts",
				source: testSourceOf(...caseOf("test.skip", '"one is one"')),
				reason: titleReason,
			},
			{
				path: "e2e/edge-first.test.ts",
				source: testSourceOf(...caseOf("test", edgeTitle)),
				reason: firstTestReason,
			},
			{
				path: "e2e/edge-first-in-suite.test.ts",
				source: lineListOf(
					...importOf("{ describe, test }"),
					...caseOf("test", happyTitle),
					"",
					'describe("suite", () => {',
					...indent(caseOf("test", edgeTitle)),
					"});",
				),
				reason: firstTestReason,
			},
			{
				path: "e2e/two-happy.test.ts",
				source: testSourceOf(
					...caseOf("test", happyTitle),
					"",
					...caseOf("test", '"happy case: two is two"'),
				),
				reason: oneHappyCaseReason,
			},
		]);
	});

	test("edge case: refuses each test outside the top level of a file or of a suite", async () => {
		const namedCase = caseOf("test", "`happy case: $".concat("{name}`"));
		await refuseEach(
			refusalListOf(placeReason, {
				"e2e/loop.test.ts": testSourceOf(
					'for (const name of ["one", "two"]) {',
					...indent(namedCase),
					"}",
				),
				"e2e/helper.test.ts": testSourceOf(
					"const declare = (name: string): void => {",
					...indent(namedCase),
					"};",
					"",
					'declare("one");',
				),
				"e2e/callback.test.ts": testSourceOf(
					'["one", "two"].map((name) =>',
					...indent(namedCase).slice(0, -1),
					"\t}),",
					");",
				),
				"e2e/branch.test.ts": testSourceOf(
					"if (process.env.CI === undefined) {",
					...indent(caseOf("test", happyTitle)),
					"}",
				),
				"e2e/nested.test.ts": testSourceOf(
					'test("happy case: one is one", () => {',
					...indent(caseOf("test", edgeTitle)),
					"});",
				),
				"e2e/suite-loop.test.ts": lineListOf(
					assertImport,
					'import { describe, test } from "node:test";',
					"",
					'for (const name of ["one", "two"]) {',
					"\tdescribe(name, () => {",
					...indent(indent(caseOf("test", happyTitle))),
					"\t});",
					"}",
				),
			}),
		);
	});
});
